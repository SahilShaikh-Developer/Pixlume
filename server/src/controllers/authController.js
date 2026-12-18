import { CSRF_COOKIE_NAME, generateCsrfToken } from '../middleware/csrfMiddleware.js';
import {
  buildRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../services/authService.js';
import { sendSuccess } from '../utils/errors.js';

export const SESSION_HINT_COOKIE_NAME = 'pixlume_has_session';

export function buildAuthController({ env, authService }) {
  const refreshCookieOpts = buildRefreshCookieOptions(env);
  const clearRefreshCookieOpts = {
    httpOnly: refreshCookieOpts.httpOnly,
    secure: refreshCookieOpts.secure,
    sameSite: refreshCookieOpts.sameSite,
    path: refreshCookieOpts.path,
  };
  const csrfCookieOpts = {
    httpOnly: false,
    secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  };
  const sessionHintCookieOpts = {
    ...csrfCookieOpts,
    maxAge: refreshCookieOpts.maxAge,
  };
  const clearSessionHintOpts = {
    httpOnly: false,
    secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  };

  return {
    getCsrf(_req, res) {
      const csrfToken = generateCsrfToken(env.CSRF_COOKIE_SECRET);
      res.cookie(CSRF_COOKIE_NAME, csrfToken, csrfCookieOpts);
      return sendSuccess(res, { data: { csrfToken } });
    },

    async googleLogin(req, res, next) {
      try {
        const result = await authService.authenticateWithGoogle({
          code: req.body.code,
          redirectUri: req.body.redirectUri,
          userAgent: req.get('user-agent'),
          ip: req.ip,
        });

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOpts);
        res.cookie(SESSION_HINT_COOKIE_NAME, '1', sessionHintCookieOpts);
        if (!req.cookies?.[CSRF_COOKIE_NAME]) {
          res.cookie(CSRF_COOKIE_NAME, generateCsrfToken(env.CSRF_COOKIE_SECRET), csrfCookieOpts);
        }

        return sendSuccess(res, {
          statusCode: 200,
          message: 'Authentication successful',
          data: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            isNewUser: result.isNewUser,
            user: result.user,
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
        const result = await authService.rotateRefreshToken({
          rawRefreshToken,
          userAgent: req.get('user-agent'),
          ip: req.ip,
        });

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOpts);
        res.cookie(SESSION_HINT_COOKIE_NAME, '1', sessionHintCookieOpts);
        return sendSuccess(res, {
          statusCode: 200,
          data: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
          },
        });
      } catch (err) {
        if (
          err?.code === 'REFRESH_TOKEN_REUSED' ||
          err?.code === 'REFRESH_TOKEN_INVALID' ||
          err?.code === 'REFRESH_TOKEN_MISSING'
        ) {
          res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOpts);
          res.clearCookie(SESSION_HINT_COOKIE_NAME, clearSessionHintOpts);
        }
        return next(err);
      }
    },

    async logout(req, res, next) {
      try {
        await authService.logoutSession({
          rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME],
          allDevices: req.body?.allDevices === true,
          authHeader: req.get('authorization') || '',
        });
        res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOpts);
        res.clearCookie(SESSION_HINT_COOKIE_NAME, clearSessionHintOpts);
        return sendSuccess(res, {
          statusCode: 200,
          message: req.body?.allDevices ? 'Logged out from all devices' : 'Logged out successfully',
        });
      } catch (err) {
        return next(err);
      }
    },

    async me(req, res, next) {
      try {
        const data = await authService.getAuthenticatedSessionSummary(req.userDoc);
        return sendSuccess(res, { statusCode: 200, data });
      } catch (err) {
        return next(err);
      }
    },
  };
}
