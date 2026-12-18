import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { vi } from 'vitest';
import { validateEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';

export function makeTestRawEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    APP_ENV: 'staging',
    PORT: '0',
    FRONTEND_URL: 'http://localhost:5173',
    BACKEND_URL: 'http://localhost:5000',
    COOKIE_SAMESITE: 'lax',
    PRO_CHECKOUT_ENABLED: 'true',
    COMMERCIAL_PRICING_APPROVED: 'false',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/pixlume_test',
    GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-google-client-secret-value',
    GOOGLE_REDIRECT_URI: 'postmessage',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    JWT_REFRESH_SECRET: 'b'.repeat(64),
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '7d',
    CSRF_COOKIE_SECRET: 'c'.repeat(64),
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-cloud-key',
    CLOUDINARY_API_SECRET: 'test-cloud-secret',
    CLOUDINARY_BASE_FOLDER: 'pixlume/test',
    CLEARBACKDROP_API_KEY: 'test-cb-key',
    CLEARBACKDROP_API_URL: 'https://clearbackdrop.com/api/v1/remove-background',
    CLEARBACKDROP_MAX_INPUT_MB: '15',
    CLEARBACKDROP_MAX_LONGEST_SIDE: '2500',
    CLEARBACKDROP_TIMEOUT_MS: '1000',
    RAZORPAY_KEY_ID: 'rzp_test_pixlume123',
    RAZORPAY_KEY_SECRET: 'test_rzp_secret_value',
    RAZORPAY_WEBHOOK_SECRET: 'test_webhook_secret_value',
    MAX_UPLOAD_SIZE_MB: '10',
    MAX_UPLOAD_MEGAPIXELS: '25',
    FREE_PLAN_MONTHLY_CREDITS: '5',
    PRO_PLAN_MONTHLY_CREDITS: '100',
    PRO_PLAN_PRICE_PAISE: '19900',
    PRO_PLAN_CURRENCY: 'INR',
    CREDIT_COST_BG_REMOVAL: '1',
    CREDIT_COST_TRANSFORM: '0',
    RECOVERY_SWEEP_INTERVAL_MS: '60000',
    OPERATION_LEASE_TTL_MS: '5000',
    GLOBAL_RATE_LIMIT_WINDOW_MS: '900000',
    GLOBAL_RATE_LIMIT_MAX: '1000',
    AUTH_RATE_LIMIT_MAX: '30',
    TRANSFORM_RATE_LIMIT_MAX: '120',
    AI_RATE_LIMIT_MAX: '20',
    ...overrides,
  };
}

export function createMockOAuthClient(usersByCode = {}) {
  return {
    getToken: vi.fn(async ({ code }) => {
      if (!usersByCode[code] && code === 'invalid') {
        throw new Error('invalid_grant');
      }
      return { tokens: { id_token: `id_token_for_${code}` } };
    }),
    verifyIdToken: vi.fn(async ({ idToken }) => {
      const code = idToken.replace('id_token_for_', '');
      const profile = usersByCode[code] || {
        sub: 'google-sub-default-1',
        email: 'maya@pixlume.ai',
        email_verified: true,
        name: 'Maya Lin',
        picture: 'https://example.com/avatar.png',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      };
      return {
        getPayload: () => profile,
      };
    }),
  };
}

export function createMockCloudinary() {
  const resources = new Map();
  const destroyed = [];

  const mock = {
    _resources: resources,
    _destroyed: destroyed,
    utils: {
      api_sign_request: vi.fn(() => 'mock_cloudinary_sig_hex'),
    },
    url: vi.fn((publicId, opts = {}) => {
      const fmt = opts.format || 'png';
      return `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.${fmt}`;
    }),
    api: {
      resource: vi.fn(async (publicId) => {
        if (!resources.has(publicId)) {
          const err = new Error('Resource not found');
          err.http_code = 404;
          throw err;
        }
        return resources.get(publicId);
      }),
    },
    uploader: {
      destroy: vi.fn(async (publicId) => {
        destroyed.push(publicId);
        const existed = resources.delete(publicId);
        return { result: existed ? 'ok' : 'not found' };
      }),
      upload: vi.fn(async (_url, opts) => {
        const fullId = `${opts.folder}/${opts.public_id}`;
        const doc = {
          public_id: fullId,
          secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${fullId}.${opts.format || 'png'}`,
          format: opts.format || 'png',
          bytes: 245_000,
          width: 1080,
          height: 1080,
          has_alpha: opts.format === 'png' || opts.format === 'webp',
        };
        resources.set(fullId, doc);
        return doc;
      }),
      upload_stream: vi.fn((opts, cb) => {
        const chunks = [];
        return {
          end(buf) {
            if (buf) chunks.push(buf);
            const fullBuf = Buffer.concat(chunks);
            const fullId = `${opts.folder}/${opts.public_id}`;
            const doc = {
              public_id: fullId,
              secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${fullId}.png`,
              format: 'png',
              bytes: fullBuf.byteLength || 1024,
              width: 1200,
              height: 900,
              has_alpha: true,
            };
            resources.set(fullId, doc);
            cb(null, doc);
          },
        };
      }),
    },
  };

  return mock;
}

export function createMockRazorpay() {
  let seq = 1;
  return {
    orders: {
      create: vi.fn(async ({ amount, currency, receipt }) => ({
        id: `order_mock_${seq++}`,
        amount,
        currency,
        receipt,
        status: 'created',
      })),
    },
  };
}

export const PNG_SAMPLE_BUFFER = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  Buffer.alloc(2048, 1),
]);

export function createMockFetch({
  clearBackdropHandler = null,
} = {}) {
  return vi.fn(async (url, opts = {}) => {
    const strUrl = String(url);

    // ClearBackdrop mock
    if (strUrl.includes('clearbackdrop.com')) {
      if (clearBackdropHandler) {
        return clearBackdropHandler(strUrl, opts);
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'image/png' }),
        arrayBuffer: async () => PNG_SAMPLE_BUFFER,
      };
    }

    // Source image download mock (Cloudinary URL)
    return {
      ok: true,
      status: 200,
      headers: new Headers({
        'content-type': 'image/png',
        'content-length': String(PNG_SAMPLE_BUFFER.byteLength),
      }),
      arrayBuffer: async () => PNG_SAMPLE_BUFFER,
    };
  });
}

export async function startMemoryReplSet({ connect = true } = {}) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  if (connect) {
    await mongoose.connect(replSet.getUri());
  }
  return replSet;
}

export async function resetCollections() {
  const cols = mongoose.connection.collections;
  for (const key of Object.keys(cols)) {
    await cols[key].deleteMany({});
  }
}

export function buildTestHarness(envOverrides = {}, depsOverrides = {}) {
  const env = validateEnv(makeTestRawEnv(envOverrides));
  const oauthClient = depsOverrides.oauthClient || createMockOAuthClient();
  const cloudinary = depsOverrides.cloudinary || createMockCloudinary();
  const razorpayClient = depsOverrides.razorpayClient || createMockRazorpay();
  const fetchImpl = depsOverrides.fetchImpl || createMockFetch();

  const created = createApp({
    env,
    deps: { oauthClient, cloudinary, razorpayClient, fetchImpl },
  });

  return {
    ...created,
    mocks: { oauthClient, cloudinary, razorpayClient, fetchImpl },
  };
}

export async function loginTestUser(app, code = 'valid_maya') {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/v1/auth/csrf');
  const csrfToken = csrfRes.body.data.csrfToken;

  const loginRes = await agent
    .post('/api/v1/auth/google')
    .set('Origin', 'http://localhost:5173')
    .set('Cookie', `pixlume_csrf_token=${csrfToken}`)
    .set('X-CSRF-Token', csrfToken)
    .send({ code, redirectUri: 'http://localhost:5173' });

  return {
    agent,
    csrfToken,
    accessToken: loginRes.body?.data?.accessToken,
    user: loginRes.body?.data?.user,
    loginRes,
  };
}

export function signHmacHex(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}
