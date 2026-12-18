import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { RefreshToken } from '../models/RefreshToken.js';
import { User } from '../models/User.js';
import { Subscription } from '../models/Subscription.js';
import { AppError } from '../utils/errors.js';
import { sanitizeClientIpHash, sha256Hex } from '../utils/sanitize.js';
import { provisionNewUserInTx, syncSubscriptionAndCredits } from './creditService.js';

export const REFRESH_COOKIE_NAME = 'pixlume_refresh_token';
const VALID_GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

function parseDurationMs(spec, fallbackMs) {
  if (typeof spec === 'number' && Number.isFinite(spec)) return spec * 1000;
  const match = String(spec || '').trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackMs;
  const num = Number(match[1]);
  const unit = match[2].toLowerCase();
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return num * mult;
}

export function buildRefreshCookieOptions(env) {
  return {
    httpOnly: true,
    secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
    maxAge: parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000),
  };
}

export function createAuthService({ env, oauthClient = null } = {}) {
  const client =
    oauthClient ||
    new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);

  function signAccessToken(user) {
    return jwt.sign(
      { sub: user._id.toString(), role: user.role },
      env.JWT_ACCESS_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRES_IN }
    );
  }

  function signRefreshToken(userId, familyId) {
    return jwt.sign(
      { sub: userId.toString(), fam: familyId, jti: crypto.randomUUID() },
      env.JWT_REFRESH_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRES_IN }
    );
  }

  async function verifyGoogleAuthCode(code, redirectUri) {
    let tokenResponse;
    try {
      tokenResponse = await client.getToken({
        code,
        redirect_uri: redirectUri || env.GOOGLE_REDIRECT_URI,
      });
    } catch {
      throw new AppError(401, 'GOOGLE_AUTH_FAILED', 'Invalid or expired Google authorization code.');
    }

    const idToken = tokenResponse?.tokens?.id_token;
    if (!idToken) {
      throw new AppError(401, 'GOOGLE_AUTH_FAILED', 'Google did not return a verifiable ID token.');
    }

    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
    } catch {
      throw new AppError(401, 'GOOGLE_AUTH_FAILED', 'Google ID token signature verification failed.');
    }

    const payload = ticket.getPayload();
    if (
      !payload ||
      payload.aud !== env.GOOGLE_CLIENT_ID ||
      !VALID_GOOGLE_ISSUERS.has(payload.iss) ||
      payload.email_verified !== true ||
      !payload.sub ||
      !payload.email
    ) {
      throw new AppError(401, 'GOOGLE_AUTH_FAILED', 'Google account email must be verified.');
    }

    return {
      googleId: String(payload.sub),
      email: String(payload.email).toLowerCase(),
      emailVerified: true,
      displayName: String(payload.name || payload.email.split('@')[0]).trim().slice(0, 80),
      avatarUrl: payload.picture || null,
    };
  }

  async function authenticateWithGoogle({ code, redirectUri, userAgent, ip }) {
    const profile = await verifyGoogleAuthCode(code, redirectUri);
    const now = new Date();
    const familyId = crypto.randomUUID();
    const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);

    let user = await User.findOne({ $or: [{ googleId: profile.googleId }, { email: profile.email }] });
    let isNewUser = false;
    let subscription;

    if (!user) {
      isNewUser = true;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const provisioned = await provisionNewUserInTx(profile, session, env);
          user = provisioned.user;
          subscription = provisioned.subscription;
        });
      } finally {
        await session.endSession();
      }
    } else {
      if (user.accountStatus !== 'active') {
        throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
      }
      user.lastLoginAt = now;
      if (profile.avatarUrl && !user.avatarUrl) {
        user.avatarUrl = profile.avatarUrl;
      }
      await user.save();
      const synced = await syncSubscriptionAndCredits(user._id, env);
      subscription = synced.subscription;
    }

    const accessToken = signAccessToken(user);
    const rawRefreshToken = signRefreshToken(user._id, familyId);

    await RefreshToken.create({
      userId: user._id,
      tokenHash: sha256Hex(rawRefreshToken),
      familyId,
      expiresAt: new Date(Date.now() + refreshTtlMs),
      userAgent: userAgent ? String(userAgent).slice(0, 512) : null,
      ipAddressHash: sanitizeClientIpHash(ip),
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: Math.floor(parseDurationMs(env.JWT_ACCESS_EXPIRES_IN, 900_000) / 1000),
      isNewUser,
      user: {
        id: user._id.toString(),
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        planCode: subscription?.planCode || 'free',
      },
    };
  }

  async function rotateRefreshToken({ rawRefreshToken, userAgent, ip }) {
    if (!rawRefreshToken) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh cookie is missing.');
    }

    let decoded;
    try {
      decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new AppError(401, 'REFRESH_TOKEN_INVALID', 'Invalid or expired refresh token.');
    }

    const incomingHash = sha256Hex(rawRefreshToken);
    const existing = await RefreshToken.findOne({ tokenHash: incomingHash });

    if (!existing) {
      // Unknown hash for a cryptographically signed token triggers family revocation
      if (decoded?.fam) {
        await RefreshToken.updateMany(
          { familyId: decoded.fam, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } }
        );
      }
      throw new AppError(401, 'REFRESH_TOKEN_INVALID', 'Refresh token session no longer valid.');
    }

    if (existing.revokedAt !== null) {
      // Refresh Token Replay Detection: revoke all tokens in familyId immediately
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } }
      );
      throw new AppError(
        401,
        'REFRESH_TOKEN_REUSED',
        'Refresh token reuse detected. All sessions in this family were revoked.'
      );
    }

    const user = await User.findById(existing.userId);
    if (!user || user.accountStatus !== 'active') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended or inactive.');
    }

    const refreshTtlMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);
    const nextRawRefresh = signRefreshToken(user._id, existing.familyId);
    const nextAccessToken = signAccessToken(user);

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [createdNext] = await RefreshToken.create(
          [
            {
              userId: user._id,
              tokenHash: sha256Hex(nextRawRefresh),
              familyId: existing.familyId,
              expiresAt: new Date(Date.now() + refreshTtlMs),
              userAgent: userAgent ? String(userAgent).slice(0, 512) : null,
              ipAddressHash: sanitizeClientIpHash(ip),
            },
          ],
          { session }
        );

        existing.revokedAt = new Date();
        existing.revokedReason = 'rotated';
        existing.replacedByTokenId = createdNext._id;
        await existing.save({ session });
      });
    } finally {
      await session.endSession();
    }

    return {
      accessToken: nextAccessToken,
      refreshToken: nextRawRefresh,
      expiresIn: Math.floor(parseDurationMs(env.JWT_ACCESS_EXPIRES_IN, 900_000) / 1000),
    };
  }

  async function logoutSession({ rawRefreshToken, allDevices = false, authHeader = '' }) {
    if (allDevices) {
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Valid access token required for Logout All Devices.');
      }
      let decoded;
      try {
        decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
      } catch {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid access token.');
      }

      await RefreshToken.updateMany(
        { userId: decoded.sub, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout_all' } }
      );
      return;
    }

    if (rawRefreshToken) {
      await RefreshToken.updateOne(
        { tokenHash: sha256Hex(rawRefreshToken), revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'logout' } }
      );
    }
  }

  async function getAuthenticatedSessionSummary(userDoc) {
    const { subscription, credits } = await syncSubscriptionAndCredits(userDoc._id, env);
    return {
      user: {
        id: userDoc._id.toString(),
        email: userDoc.email,
        displayName: userDoc.displayName,
        avatarUrl: userDoc.avatarUrl,
        role: userDoc.role,
        preferences: userDoc.preferences,
        createdAt: userDoc.createdAt,
      },
      subscription: {
        id: subscription._id.toString(),
        planCode: subscription.planCode,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        manualRenewalOnly: true,
      },
      credits: {
        planCode: credits.planCode,
        availableCredits: credits.availableCredits,
        monthlyAllowance: credits.monthlyAllowance,
        usedCreditsThisPeriod: credits.usedCreditsThisPeriod,
        lifetimeCreditsUsed: credits.lifetimeCreditsUsed,
        totalUploadsCount: credits.totalUploadsCount,
        totalEditsCount: credits.totalEditsCount,
        totalBgRemovalsCount: credits.totalBgRemovalsCount,
        periodStart: credits.periodStart,
        periodEnd: credits.periodEnd,
      },
    };
  }

  return {
    authenticateWithGoogle,
    rotateRefreshToken,
    logoutSession,
    getAuthenticatedSessionSummary,
  };
}
