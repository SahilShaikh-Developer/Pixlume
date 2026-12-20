import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(5000),
  FRONTEND_URL: z.string().min(1),
  BACKEND_URL: z.string().url().default('http://localhost:5000'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  PRO_CHECKOUT_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  COMMERCIAL_PRICING_APPROVED: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  RAZORPAY_PROD_TEST_MODE_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS: z.string().optional().default(''),

  MONGODB_URI: z.string().min(1),

  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.string().min(1).default('postmessage'),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters (256-bit)'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters (256-bit)'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default('7d'),
  CSRF_COOKIE_SECRET: z.string().min(32, 'CSRF_COOKIE_SECRET must be at least 32 characters'),

  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  CLOUDINARY_BASE_FOLDER: z
    .string()
    .trim()
    .min(1)
    .default('pixlume/development')
    .transform((s) => s.replace(/^\/+|\/+$/g, '')),

  CLEARBACKDROP_API_KEY: z.string().min(1),
  CLEARBACKDROP_API_URL: z
    .string()
    .url()
    .default('https://clearbackdrop.com/api/v1/remove-background')
    .refine((val) => {
      const parsed = new URL(val);
      return !parsed.hostname.startsWith('www.');
    }, 'CLEARBACKDROP_API_URL must never use the www subdomain'),
  CLEARBACKDROP_MAX_INPUT_MB: z.coerce.number().positive().max(15).default(15),
  CLEARBACKDROP_MAX_LONGEST_SIDE: z.coerce.number().int().min(0).max(8000).default(2500),
  CLEARBACKDROP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(60000),

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(10),
  MAX_UPLOAD_MEGAPIXELS: z.coerce.number().positive().default(25),

  FREE_PLAN_MONTHLY_CREDITS: z.coerce.number().int().min(0).default(5),
  PRO_PLAN_MONTHLY_CREDITS: z.coerce.number().int().min(1).default(100),
  PRO_PLAN_PRICE_PAISE: z.coerce.number().int().positive().default(19900),
  PRO_PLAN_CURRENCY: z.string().length(3).toUpperCase().default('INR'),
  CREDIT_COST_BG_REMOVAL: z.coerce.number().int().min(1).default(1),
  CREDIT_COST_TRANSFORM: z.coerce.number().int().min(0).default(0),

  RECOVERY_SWEEP_INTERVAL_MS: z.coerce.number().int().min(500).default(60000),
  OPERATION_LEASE_TTL_MS: z.coerce.number().int().min(1000).default(120000),

  GLOBAL_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  GLOBAL_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(30),
  TRANSFORM_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
});

export function validateEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`ENV_VALIDATION_FAILED: ${issues}`);
  }

  const cfg = parsed.data;
  if (cfg.NODE_ENV !== 'test' && cfg.PORT < 1) {
    throw new Error('ENV_VALIDATION_FAILED: PORT must be >= 1 when NODE_ENV is not test.');
  }

  if (cfg.JWT_ACCESS_SECRET === cfg.JWT_REFRESH_SECRET) {
    throw new Error('SECURITY_ERROR: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct.');
  }

  const rawAllowlistIds = cfg.RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS.split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const objectIdRegex = /^[a-fA-F0-9]{24}$/;
  if (rawAllowlistIds.some((id) => !objectIdRegex.test(id))) {
    throw new Error(
      'ENV_VALIDATION_FAILED: RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS must contain only comma-separated 24-character MongoDB ObjectIds.'
    );
  }
  const razorpayProdTestAllowlistUserIds = Object.freeze(
    [...new Set(rawAllowlistIds.map((id) => id.toLowerCase()))]
  );

  if (cfg.RAZORPAY_PROD_TEST_MODE_ENABLED) {
    if (cfg.APP_ENV !== 'production') {
      throw new Error(
        'ENV_VALIDATION_FAILED: RAZORPAY_PROD_TEST_MODE_ENABLED can only be true when APP_ENV=production.'
      );
    }
    if (cfg.COMMERCIAL_PRICING_APPROVED) {
      throw new Error(
        'SECURITY_ERROR: RAZORPAY_PROD_TEST_MODE_ENABLED must be false when COMMERCIAL_PRICING_APPROVED=true.'
      );
    }
    if (cfg.PRO_CHECKOUT_ENABLED) {
      throw new Error(
        'SECURITY_ERROR: PRO_CHECKOUT_ENABLED must remain false when RAZORPAY_PROD_TEST_MODE_ENABLED=true.'
      );
    }
    if (!cfg.RAZORPAY_KEY_ID || !cfg.RAZORPAY_KEY_SECRET || !cfg.RAZORPAY_WEBHOOK_SECRET) {
      throw new Error(
        'ENV_VALIDATION_FAILED: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required when RAZORPAY_PROD_TEST_MODE_ENABLED=true.'
      );
    }
    if (!cfg.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
      throw new Error(
        'SECURITY_ERROR: RAZORPAY_KEY_ID must start with rzp_test_ when RAZORPAY_PROD_TEST_MODE_ENABLED=true.'
      );
    }
    if (razorpayProdTestAllowlistUserIds.length === 0) {
      throw new Error(
        'SECURITY_ERROR: RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS must specify at least one valid MongoDB user ID when RAZORPAY_PROD_TEST_MODE_ENABLED=true.'
      );
    }
  } else if (cfg.APP_ENV === 'production' && cfg.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
    throw new Error(
      'SECURITY_ERROR: Razorpay Test Mode keys (rzp_test_*) are prohibited when APP_ENV=production.'
    );
  }

  if (
    cfg.PRO_CHECKOUT_ENABLED &&
    (!cfg.RAZORPAY_KEY_ID || !cfg.RAZORPAY_KEY_SECRET || !cfg.RAZORPAY_WEBHOOK_SECRET)
  ) {
    throw new Error(
      'ENV_VALIDATION_FAILED: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required when PRO_CHECKOUT_ENABLED=true.'
    );
  }

  if (cfg.OPERATION_LEASE_TTL_MS <= cfg.CLEARBACKDROP_TIMEOUT_MS) {
    throw new Error(
      'ENV_VALIDATION_FAILED: OPERATION_LEASE_TTL_MS must exceed CLEARBACKDROP_TIMEOUT_MS to prevent premature lease theft.'
    );
  }

  const frontendOrigins = cfg.FRONTEND_URL.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (frontendOrigins.length === 0 || frontendOrigins.some((o) => o === '*')) {
    throw new Error('SECURITY_ERROR: FRONTEND_URL must specify explicit origin(s) and cannot contain wildcard (*).');
  }

  return Object.freeze({
    ...cfg,
    frontendOrigins,
    razorpayProdTestAllowlistUserIds,
    isProduction: cfg.APP_ENV === 'production' || cfg.NODE_ENV === 'production',
    maxUploadSizeBytes: Math.round(cfg.MAX_UPLOAD_SIZE_MB * 1024 * 1024),
    maxUploadPixels: Math.round(cfg.MAX_UPLOAD_MEGAPIXELS * 1_000_000),
    clearBackdropMaxInputBytes: Math.round(cfg.CLEARBACKDROP_MAX_INPUT_MB * 1024 * 1024),
  });
}
