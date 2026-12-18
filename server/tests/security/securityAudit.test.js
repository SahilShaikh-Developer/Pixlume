import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env.js';
import { Image } from '../../src/models/Image.js';
import { User } from '../../src/models/User.js';
import {
  buildTestHarness,
  loginTestUser,
  makeTestRawEnv,
  resetCollections,
  startMemoryReplSet,
} from '../helpers/testFixtures.js';

describe('Security Enforcement: CORS, CSRF, Rate Limiters & Payment Signature Checks', () => {
  let replSet;

  beforeAll(async () => {
    replSet = await startMemoryReplSet();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  beforeEach(async () => {
    await resetCollections();
  });

  it('blocks disallowed CORS origins and missing/tampered X-CSRF-Token headers with 403', async () => {
    const { app } = buildTestHarness();
    const agent = request.agent(app);

    const badCors = await request(app)
      .get('/api/v1/subscriptions/plans')
      .set('Origin', 'https://malicious.example.com');
    expect(badCors.status).toBe(403);
    expect(badCors.body.error.code).toBe('CORS_ORIGIN_DENIED');

    // Mutating request without CSRF token rejected cleanly
    const noCsrf = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .send({ code: 'valid' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // Wrong Origin on referer/origin with valid CSRF rejected cleanly
    const csrf = (await agent.get('/api/v1/auth/csrf')).body.data.csrfToken;
    const evilOriginWithToken = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'https://evil-phish.example')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'valid' });
    expect(evilOriginWithToken.status).toBe(403);

    // Unsigned / forged matching CSRF cookie + header rejected (CSRF_COOKIE_SECRET HMAC enforced)
    const forgedCsrf = await request(app)
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', ['pixlume_csrf_token=attacker_forged_nonce'])
      .set('X-CSRF-Token', 'attacker_forged_nonce')
      .send({ code: 'valid' });
    expect(forgedCsrf.status).toBe(403);
    expect(forgedCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // Wildcard origin rejected at env validation
    expect(() => validateEnv(makeTestRawEnv({ FRONTEND_URL: '*' }))).toThrow(/wildcard/i);
  });

  it('enforces configurable strict route rate limits (Auth & AI) independently of 1000/15m global burst', async () => {
    const { app } = buildTestHarness({
      AUTH_RATE_LIMIT_MAX: '2',
      GLOBAL_RATE_LIMIT_MAX: '1000',
    });
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/v1/auth/csrf')).body.data.csrfToken;

    await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'valid_1' });
    await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'valid_2' });

    const throttled = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'valid_3' });
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('rejects forged Razorpay checkout and webhook HMAC signatures cleanly with 400 and disables checkout when PRO_CHECKOUT_ENABLED=false', async () => {
    const { app } = buildTestHarness({ PRO_CHECKOUT_ENABLED: 'false' });
    const { agent, csrfToken, accessToken } = await loginTestUser(app);

    const disabledOrder = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    expect(disabledOrder.status).toBe(503);
    expect(disabledOrder.body.error.code).toBe('PAYMENTS_UNAVAILABLE');

    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_bad_sig')
      .set('X-Razorpay-Signature', 'forged_hex_sig')
      .send(JSON.stringify({ event: 'payment.captured' }));
    expect(badWebhook.status).toBe(400);
    expect(badWebhook.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const nonJsonWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'text/plain')
      .set('x-razorpay-event-id', 'evt_non_json')
      .set('X-Razorpay-Signature', 'forged_hex_sig')
      .send('raw-body-without-json-ct');
    expect(nonJsonWebhook.status).toBe(400);
    expect(nonJsonWebhook.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const badVerify = await agent
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        razorpayOrderId: 'order_none',
        razorpayPaymentId: 'pay_none',
        razorpaySignature: 'forged',
      });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');
  });

  it('enforces HS256 JWT validation (blocks alg=none, refresh secret reuse), Helmet headers, production error masking, and timeout invariants', async () => {
    const rawDefaults = makeTestRawEnv();
    delete rawDefaults.CLEARBACKDROP_TIMEOUT_MS;
    delete rawDefaults.OPERATION_LEASE_TTL_MS;
    const defaultEnv = validateEnv(rawDefaults);
    expect(defaultEnv.CLEARBACKDROP_TIMEOUT_MS).toBe(60000);
    expect(defaultEnv.OPERATION_LEASE_TTL_MS).toBe(120000);

    expect(() =>
      validateEnv(
        makeTestRawEnv({
          CLEARBACKDROP_TIMEOUT_MS: '90000',
          OPERATION_LEASE_TTL_MS: '60000',
        })
      )
    ).toThrow(/OPERATION_LEASE_TTL_MS must exceed CLEARBACKDROP_TIMEOUT_MS/i);

    const { app, env } = buildTestHarness({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      PORT: '5000',
      RAZORPAY_KEY_ID: 'rzp_live_blocked_checkout',
      PRO_CHECKOUT_ENABLED: 'true',
      COMMERCIAL_PRICING_APPROVED: 'false',
    });
    const { agent, csrfToken, accessToken, user, loginRes } = await loginTestUser(app);
    const refreshSetCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('pixlume_refresh_token=')
    );
    expect(refreshSetCookie).toMatch(/HttpOnly/i);
    expect(refreshSetCookie).toMatch(/Secure/i);

    // Helmet security headers present & X-Powered-By absent
    const plansRes = await request(app).get('/api/v1/subscriptions/plans');
    expect(plansRes.headers['x-content-type-options']).toBe('nosniff');
    expect(plansRes.headers['x-powered-by']).toBeUndefined();
    expect(plansRes.headers['ratelimit-limit']).toBe('1000');
    expect(plansRes.body.data.checkoutEnabled).toBe(false);

    // Production Secure CSRF cookie is not replayed over plain HTTP agent without explicit TLS/header;
    // with valid CSRF cookie present, production checkout stays 503 PAYMENTS_UNAVAILABLE until commercial pricing approved
    const prodOrderNoHttpSecure = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    expect(prodOrderNoHttpSecure.status).toBe(403);

    const prodOrder = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', [`pixlume_csrf_token=${csrfToken}`])
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    expect(prodOrder.status).toBe(503);
    expect(prodOrder.body.error.code).toBe('PAYMENTS_UNAVAILABLE');

    // Malformed JSON rejected with 400 (no stack trace)
    const malformed = await request(app)
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .set('Cookie', [`pixlume_csrf_token=${csrfToken}`])
      .set('Content-Type', 'application/json')
      .send('{bad-json');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('MALFORMED_JSON');
    expect(malformed.body.error.stack).toBeUndefined();

    // JWT alg=none forgery & wrong-secret JWT rejected cleanly with 401
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const unsignedPayload = Buffer.from(JSON.stringify({ sub: user.id, role: 'user' })).toString('base64url');
    const algNoneJwt = `${unsignedHeader}.${unsignedPayload}.`;
    const refreshSecretJwt = jwt.sign({ sub: user.id, role: 'user' }, env.JWT_REFRESH_SECRET, {
      algorithm: 'HS256',
      expiresIn: '15m',
    });

    for (const forged of [algNoneJwt, refreshSecretJwt, `${accessToken}tamper`]) {
      const r = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${forged}`);
      expect(r.status).toBe(401);
      expect(r.body.error.code).toBe('UNAUTHORIZED');
    }

    // Unexpected internal error in production never leaks stack or message
    const origFind = User.findById;
    User.findById = () => {
      throw new Error('SENSITIVE_DB_SECRET_LEAK');
    };
    try {
      const errRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(errRes.status).toBe(500);
      expect(JSON.stringify(errRes.body)).not.toContain('SENSITIVE_DB_SECRET_LEAK');
      expect(errRes.body.error.stack).toBeUndefined();
    } finally {
      User.findById = origFind;
    }
  });

  it('blocks SVG/HTML/PDF uploads, path-traversal publicIds, 8000x8000 Resizer, ReDoS search, AI limiter bursts, and price tampering', async () => {
    const { app, mocks } = buildTestHarness({
      AI_RATE_LIMIT_MAX: '2',
      TRANSFORM_RATE_LIMIT_MAX: '6',
      PRO_CHECKOUT_ENABLED: 'true',
    });
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);

    // 1. Adversarial SVG, HTML & PDF uploads in Cloudinary are rejected and destroyed before Image creation
    for (const [ext, fname] of [
      ['svg', 'xss.svg'],
      ['html', 'phish.html'],
      ['pdf', 'doc.pdf'],
    ]) {
      const pubId = `pixlume/test/users/${user.id}/originals/bad_${ext}`;
      mocks.cloudinary._resources.set(pubId, {
        public_id: pubId,
        secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${pubId}.${ext}`,
        format: ext,
        bytes: 4096,
        width: 500,
        height: 500,
      });

      const res = await agent
        .post('/api/v1/images')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Origin', 'http://localhost:5173')
        .set('X-CSRF-Token', csrfToken)
        .send({ cloudinaryPublicId: pubId, originalFilename: fname });
      expect(res.status).toBe(415);
      expect(mocks.cloudinary.uploader.destroy).toHaveBeenCalledWith(pubId, {
        invalidate: true,
        resource_type: 'image',
      });
    }
    expect(await Image.countDocuments()).toBe(0);

    // 2. Path traversal in cloudinaryPublicId blocked with 403 INVALID_ASSET_OWNERSHIP
    const traversal = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        cloudinaryPublicId: `pixlume/test/users/${user.id}/originals/../../other/originals/steal`,
        originalFilename: 'steal.png',
      });
    expect(traversal.status).toBe(403);
    expect(traversal.body.error.code).toBe('INVALID_ASSET_OWNERSHIP');

    // 3. Seed one valid image -> verify 8000x8000 Resizer block, ReDoS search safety & AI rate limiter
    const validPub = `pixlume/test/users/${user.id}/originals/ok_sec_1`;
    mocks.cloudinary._resources.set(validPub, {
      public_id: validPub,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${validPub}.png`,
      format: 'png',
      bytes: 100_000,
      width: 1000,
      height: 1000,
    });
    const regOk = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ cloudinaryPublicId: validPub, originalFilename: 'safe.png' });
    const imgId = regOk.body.data.image.id;

    const maxResizer = await agent
      .post('/api/v1/transforms/resize')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        imageId: imgId,
        action: 'preview',
        preset: 'custom',
        width: 8000,
        height: 8000,
        maintainAspectRatio: false,
        cropMode: 'scale',
      });
    expect(maxResizer.status).toBe(400);

    const redosSearch = await agent
      .get('/api/v1/images')
      .query({ search: '((((a+)+)+)+)+$' })
      .set('Authorization', `Bearer ${accessToken}`);
    expect(redosSearch.status).toBe(200);
    expect(redosSearch.body.data.images).toHaveLength(0);

    // 4. Client price tampering on Pro order rejected cleanly with 400
    const priceTamper = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro', amountPaise: 1 });
    expect(priceTamper.status).toBe(400);
    expect(priceTamper.body.error.code).toBe('VALIDATION_ERROR');

    // 5. AI limiter triggers 429 on 3rd burst request when AI_RATE_LIMIT_MAX=2
    for (let i = 1; i <= 2; i += 1) {
      const r = await agent
        .post('/api/v1/ai/remove-background')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Origin', 'http://localhost:5173')
        .set('X-CSRF-Token', csrfToken)
        .send({ imageId: imgId, idempotencyKey: `ai_lim_${i}` });
      expect(r.status).toBe(201);
    }
    const aiThrottled = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: imgId, idempotencyKey: 'ai_lim_3' });
    expect(aiThrottled.status).toBe(429);
    expect(aiThrottled.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

    // 6. Transform limiter enforces stricter cap independently of global 1000/15m
    const trnThrottled = await agent
      .post('/api/v1/transforms/compress')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: imgId, action: 'preview', preset: 'balanced', quality: 65 });
    expect(trnThrottled.status).toBe(429);
    expect(trnThrottled.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
