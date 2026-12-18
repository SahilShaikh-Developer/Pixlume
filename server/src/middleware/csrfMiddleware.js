import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { safeTimingEqual } from '../utils/sanitize.js';

export const CSRF_COOKIE_NAME = 'pixlume_csrf_token';

function signCsrfNonce(nonce, secret) {
  return crypto.createHmac('sha256', secret).update(nonce).digest('hex');
}

export function generateCsrfToken(secret) {
  const nonce = crypto.randomBytes(24).toString('hex');
  if (!secret) return nonce;
  return `${nonce}.${signCsrfNonce(nonce, secret)}`;
}

export function verifySignedCsrfToken(token, secret) {
  if (typeof token !== 'string' || !token) return false;
  if (!secret) return true;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const nonce = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!nonce || !sig) return false;
  return safeTimingEqual(sig, signCsrfNonce(nonce, secret));
}

export function buildCsrfMiddleware(env) {
  const allowedOrigins = new Set(env.frontendOrigins);

  return function csrfMiddleware(req, _res, next) {
    const method = req.method.toUpperCase();
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      return next();
    }

    // Razorpay webhooks bypass CSRF and are authenticated via raw-body HMAC
    if (req.path === '/api/v1/payments/webhook') {
      return next();
    }

    // Strict Origin / Referer check when present (or mandatory on browser cookie routes)
    const originHeader = req.get('origin');
    const refererHeader = req.get('referer');

    let requestOrigin = null;
    if (originHeader) {
      requestOrigin = originHeader.replace(/\/+$/, '');
    } else if (refererHeader) {
      try {
        requestOrigin = new URL(refererHeader).origin;
      } catch {
        requestOrigin = '__invalid__';
      }
    }

    if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
      return next(new AppError(403, 'CSRF_ORIGIN_FORBIDDEN', 'Origin not allowed for CSRF-protected request.'));
    }

    // Cookie-relying auth endpoints require double-submit HMAC-bound token verification
    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = req.get('x-csrf-token');

    if (
      !cookieToken ||
      !headerToken ||
      !safeTimingEqual(cookieToken, headerToken) ||
      !verifySignedCsrfToken(cookieToken, env.CSRF_COOKIE_SECRET)
    ) {
      return next(new AppError(403, 'CSRF_TOKEN_INVALID', 'Missing or invalid X-CSRF-Token.'));
    }

    return next();
  };
}
