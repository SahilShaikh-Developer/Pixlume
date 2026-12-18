import rateLimit from 'express-rate-limit';

function buildRateLimitResponse(message) {
  return {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message,
    },
  };
}

function userOrIpKey(req) {
  return req.user?.id ? `user:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
}

export function createRateLimiters(env) {
  const globalLimiter = rateLimit({
    windowMs: env.GLOBAL_RATE_LIMIT_WINDOW_MS,
    max: env.GLOBAL_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/api/v1/health' || req.path === '/api/v1/payments/webhook',
    handler: (_req, res) =>
      res.status(429).json(buildRateLimitResponse('Too many requests. Please slow down.')),
  });

  const authLimiter = rateLimit({
    windowMs: env.GLOBAL_RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json(buildRateLimitResponse('Too many authentication attempts. Try again later.')),
  });

  const transformLimiter = rateLimit({
    windowMs: 60_000,
    max: env.TRANSFORM_RATE_LIMIT_MAX,
    keyGenerator: userOrIpKey,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json(buildRateLimitResponse('Too many transform/upload requests. Wait a moment.')),
  });

  const aiLimiter = rateLimit({
    windowMs: 60_000,
    max: env.AI_RATE_LIMIT_MAX,
    keyGenerator: userOrIpKey,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json(buildRateLimitResponse('AI background removal rate limit reached. Try again shortly.')),
  });

  return { globalLimiter, authLimiter, transformLimiter, aiLimiter };
}
