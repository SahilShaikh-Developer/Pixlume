import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CreditTransaction } from '../src/models/CreditTransaction.js';
import { Image } from '../src/models/Image.js';
import { Payment } from '../src/models/Payment.js';
import { ProcessingOperation } from '../src/models/ProcessingOperation.js';
import { Subscription } from '../src/models/Subscription.js';
import { UsageCredit } from '../src/models/UsageCredit.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import {
  buildTestHarness,
  createMockFetch,
  loginTestUser,
  PNG_SAMPLE_BUFFER,
  resetCollections,
  signHmacHex,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('ClearBackdrop AI Integration & Durable Razorpay Webhooks / Billing', () => {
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

  async function seedUserImage(app, mocks, userId, filename = 'portrait.png') {
    const publicId = `pixlume/test/users/${userId}/originals/img_${Date.now()}`;
    mocks.cloudinary._resources.set(publicId, {
      public_id: publicId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.png`,
      format: 'png',
      bytes: 600_000,
      width: 2400,
      height: 1800,
      has_alpha: false,
    });
    return Image.create({
      ownerId: userId,
      assetRole: 'original',
      processingType: 'upload',
      originalFilename: filename,
      cloudinaryPublicId: publicId,
      secureUrl: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.png`,
      thumbnailUrl: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.png`,
      format: 'png',
      mimeType: 'image/png',
      bytes: 600_000,
      width: 2400,
      height: 1800,
    });
  }

  it('calls verified ClearBackdrop URL with X-API-Key & multipart "image", handles duplicate key idempotency, and refunds cleanly on 429 / timeout / > 10 MB PNG', async () => {
    let scenario = 'ok';
    const capturedRequests = [];

    const fetchImpl = createMockFetch({
      clearBackdropHandler: async (url, opts) => {
        capturedRequests.push({ url, opts });
        if (scenario === '429') {
          return {
            ok: false,
            status: 429,
            headers: new Headers(),
            arrayBuffer: async () => Buffer.alloc(0),
          };
        }
        if (scenario === 'timeout') {
          const err = new Error('Timed out');
          err.name = 'TimeoutError';
          throw err;
        }
        if (scenario === 'oversized_png') {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'image/png' }),
            arrayBuffer: async () =>
              Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(11 * 1024 * 1024)]),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/png' }),
          arrayBuffer: async () => PNG_SAMPLE_BUFFER,
        };
      },
    });

    const { app, mocks } = buildTestHarness({}, { fetchImpl });
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);
    const img = await seedUserImage(app, mocks, user.id);

    // 1. Success + Exact Contract Verification + Idempotency Duplicate Request Replay
    const reqKey = 'idem_key_unique_001';
    const res1 = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: img._id.toString(), idempotencyKey: reqKey });

    expect(res1.status).toBe(201);
    expect(res1.body.data.processedImage.hasTransparency).toBe(true);
    expect(res1.body.data.credits.remaining).toBe(4);
    expect(capturedRequests).toHaveLength(1);
    expect(capturedRequests[0].url).toBe('https://clearbackdrop.com/api/v1/remove-background');
    expect(capturedRequests[0].opts.headers['X-API-Key']).toBe('test-cb-key');
    expect(capturedRequests[0].opts.body.get('image')).toBeTruthy();

    // Duplicate retry with same idempotencyKey returns existing completed result with NO extra debit or AI call
    const resDup = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: img._id.toString(), idempotencyKey: reqKey });
    expect(resDup.status).toBe(200);
    expect(capturedRequests).toHaveLength(1);
    expect((await UsageCredit.findOne({ userId: user.id })).availableCredits).toBe(4);

    // 2. HTTP 429 shared key rate limit -> refunds credit
    scenario = '429';
    const res429 = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: img._id.toString(), idempotencyKey: 'key_429' });
    expect(res429.status).toBe(429);
    expect(res429.body.error.code).toBe('AI_PROVIDER_RATE_LIMIT');
    expect((await UsageCredit.findOne({ userId: user.id })).availableCredits).toBe(4);

    // 3. Timeout -> 504 + refunds credit
    scenario = 'timeout';
    const resTimeout = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: img._id.toString(), idempotencyKey: 'key_timeout' });
    expect(resTimeout.status).toBe(504);
    expect((await UsageCredit.findOne({ userId: user.id })).availableCredits).toBe(4);

    // 4. Returned transparent PNG > 10 MB -> 422 OUTPUT_EXCEEDS_STORAGE_LIMIT + refunds credit
    scenario = 'oversized_png';
    const resOversized = await agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId: img._id.toString(), idempotencyKey: 'key_oversized' });
    expect(resOversized.status).toBe(422);
    expect(resOversized.body.error.code).toBe('OUTPUT_EXCEEDS_STORAGE_LIMIT');
    expect((await UsageCredit.findOne({ userId: user.id })).availableCredits).toBe(4);
    expect(await ProcessingOperation.countDocuments({ userId: user.id, status: 'refunded' })).toBe(3);
  });

  it('persists durable WebhookEvent (x-razorpay-event-id) before 200 OK, deduplicates replays, blocks concurrent verify+webhook double grants, and enforces active Pro 409', async () => {
    const { app, env } = buildTestHarness();
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);

    const orderRes = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    const { orderId } = orderRes.body.data;
    const payId = 'pay_race_test_1';

    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: payId, order_id: orderId, status: 'captured' },
        },
      },
    });
    const whSig = signHmacHex(webhookPayload, env.RAZORPAY_WEBHOOK_SECRET);
    const clientSig = signHmacHex(`${orderId}|${payId}`, env.RAZORPAY_KEY_SECRET);

    // Reject missing x-razorpay-event-id
    const missingEvtId = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', whSig)
      .send(webhookPayload);
    expect(missingEvtId.status).toBe(400);
    expect(missingEvtId.body.error.code).toBe('MISSING_EVENT_ID');

    // Concurrent client verify + webhook delivery -> fulfills STRICTLY ONCE
    const [verifyRes, whRes] = await Promise.all([
      agent
        .post('/api/v1/payments/verify')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Origin', 'http://localhost:5173')
        .set('X-CSRF-Token', csrfToken)
        .send({ razorpayOrderId: orderId, razorpayPaymentId: payId, razorpaySignature: clientSig }),
      request(app)
        .post('/api/v1/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-event-id', 'evt_razorpay_123')
        .set('X-Razorpay-Signature', whSig)
        .send(webhookPayload),
    ]);

    expect(verifyRes.status).toBe(200);
    expect(whRes.status).toBe(200);
    expect(whRes.body.received).toBe(true);

    // Duplicate webhook eventId returns 200 deduplicated
    const dupWhRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_razorpay_123')
      .set('X-Razorpay-Signature', whSig)
      .send(webhookPayload);
    expect(dupWhRes.status).toBe(200);
    expect(dupWhRes.body.deduplicated).toBe(true);

    // Verify zero double credits across verify + webhook
    const wallet = await UsageCredit.findOne({ userId: user.id });
    expect(wallet.availableCredits).toBe(100);
    expect(await CreditTransaction.countDocuments({ userId: user.id, type: 'plan_upgrade' })).toBe(1);
    expect(await Subscription.countDocuments({ userId: user.id, status: 'active' })).toBe(1);
    expect((await Payment.findOne({ razorpayOrderId: orderId })).creditsGranted).toBe(100);
    expect((await WebhookEvent.findOne({ eventId: 'evt_razorpay_123' })).processingStatus).toBe('processed');

    // Duplicate Pro order blocked with 409 ALREADY_SUBSCRIBED while Pro active
    const secondOrder = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    expect(secondOrder.status).toBe(409);
    expect(secondOrder.body.error.code).toBe('ALREADY_SUBSCRIBED');

    // Read endpoints: subscription/current, credits/balance, credits/transactions, payments/history
    const [subRes, balRes, txRes, payHistRes] = await Promise.all([
      agent.get('/api/v1/subscriptions/current').set('Authorization', `Bearer ${accessToken}`),
      agent.get('/api/v1/credits/balance').set('Authorization', `Bearer ${accessToken}`),
      agent.get('/api/v1/credits/transactions').set('Authorization', `Bearer ${accessToken}`),
      agent.get('/api/v1/payments/history').set('Authorization', `Bearer ${accessToken}`),
    ]);
    expect(subRes.status).toBe(200);
    expect(subRes.body.data.subscription.manualRenewalOnly).toBe(true);
    expect(balRes.status).toBe(200);
    expect(balRes.body.data.availableCredits).toBe(100);
    expect(txRes.status).toBe(200);
    expect(txRes.body.data.transactions.length).toBeGreaterThanOrEqual(2);
    expect(payHistRes.status).toBe(200);
    expect(payHistRes.body.data.payments).toHaveLength(1);
  });
});
