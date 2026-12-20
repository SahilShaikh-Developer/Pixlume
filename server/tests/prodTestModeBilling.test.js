import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/config/env.js';
import { getPlansConfig } from '../src/config/plans.js';
import { CreditTransaction } from '../src/models/CreditTransaction.js';
import { Payment } from '../src/models/Payment.js';
import { Subscription } from '../src/models/Subscription.js';
import { UsageCredit } from '../src/models/UsageCredit.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import { createRazorpayService } from '../src/services/razorpayService.js';
import {
  buildTestHarness,
  createMockOAuthClient,
  createMockRazorpay,
  loginTestUser,
  makeTestRawEnv,
  resetCollections,
  signHmacHex,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('Restricted Production Razorpay Test Mode', () => {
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

  function makeOAuthMultiUser() {
    return createMockOAuthClient({
      code_owner: {
        sub: 'google-sub-owner-1',
        email: 'owner@pixlume.ai',
        email_verified: true,
        name: 'Owner Test Account',
        picture: 'https://example.com/owner.png',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      },
      code_other: {
        sub: 'google-sub-other-2',
        email: 'ordinary@pixlume.ai',
        email_verified: true,
        name: 'Ordinary User',
        picture: 'https://example.com/other.png',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      },
    });
  }

  function makeProdTestEnvOverrides(allowlistIds, extra = {}) {
    return {
      NODE_ENV: 'production',
      APP_ENV: 'production',
      PORT: '5000',
      PRO_CHECKOUT_ENABLED: 'false',
      COMMERCIAL_PRICING_APPROVED: 'false',
      RAZORPAY_PROD_TEST_MODE_ENABLED: 'true',
      RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS: allowlistIds.join(','),
      RAZORPAY_KEY_ID: 'rzp_test_prod_restricted',
      RAZORPAY_KEY_SECRET: 'prod_test_rzp_secret_value',
      RAZORPAY_WEBHOOK_SECRET: 'prod_test_webhook_secret_value',
      PRO_PLAN_PRICE_PAISE: '19900',
      PRO_PLAN_MONTHLY_CREDITS: '100',
      ...extra,
    };
  }

  async function seedTwoUsersWithProdApp() {
    const oauthClient = makeOAuthMultiUser();
    const razorpayClient = createMockRazorpay();
    const bootstrap = buildTestHarness(
      {
        NODE_ENV: 'production',
        APP_ENV: 'production',
        PORT: '5000',
        PRO_CHECKOUT_ENABLED: 'false',
        COMMERCIAL_PRICING_APPROVED: 'false',
        RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
      },
      { oauthClient, razorpayClient }
    );
    const owner = await loginTestUser(bootstrap.app, 'code_owner');
    const other = await loginTestUser(bootstrap.app, 'code_other');

    const prodTest = buildTestHarness(
      makeProdTestEnvOverrides([owner.user.id]),
      { oauthClient, razorpayClient }
    );

    return { owner, other, prodTest, oauthClient, razorpayClient };
  }

  function postMutating(app, path, { accessToken, csrfToken, body }) {
    return request(app)
      .post(path)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', [`pixlume_csrf_token=${csrfToken}`])
      .set('X-CSRF-Token', csrfToken)
      .send(body);
  }

  it('validates env guards strictly for RAZORPAY_PROD_TEST_MODE_ENABLED', () => {
    const sampleId = new mongoose.Types.ObjectId().toString();

    // Valid production test-mode config passes while preserving NODE_ENV=production & APP_ENV=production
    const valid = validateEnv(makeTestRawEnv(makeProdTestEnvOverrides([sampleId])));
    expect(valid.NODE_ENV).toBe('production');
    expect(valid.APP_ENV).toBe('production');
    expect(valid.RAZORPAY_PROD_TEST_MODE_ENABLED).toBe(true);
    expect(valid.COMMERCIAL_PRICING_APPROVED).toBe(false);
    expect(valid.PRO_CHECKOUT_ENABLED).toBe(false);
    expect(valid.razorpayProdTestAllowlistUserIds).toEqual([sampleId.toLowerCase()]);

    // Public catalog remains unapproved & disabled even when prod test mode is enabled
    const publicCatalog = getPlansConfig(valid);
    expect(publicCatalog.checkoutEnabled).toBe(false);
    expect(publicCatalog.pro.pricePaise).toBeNull();
    expect(publicCatalog.pro.priceLabel).toBe('Pricing Pending');
    expect(publicCatalog.pro.isPriceConfirmed).toBe(false);

    // Rejects live key in test mode
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { RAZORPAY_KEY_ID: 'rzp_live_forbidden' }))
      )
    ).toThrow(/must start with rzp_test_/i);

    // Rejects invalid/non-prefixed key in test mode
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { RAZORPAY_KEY_ID: 'invalid_key_123' }))
      )
    ).toThrow(/must start with rzp_test_/i);

    // Rejects missing secrets in test mode
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { RAZORPAY_WEBHOOK_SECRET: '' }))
      )
    ).toThrow(/RAZORPAY_WEBHOOK_SECRET/i);

    // Rejects empty allowlist in test mode
    expect(() =>
      validateEnv(makeTestRawEnv(makeProdTestEnvOverrides([])))
    ).toThrow(/at least one valid MongoDB user ID/i);

    // Rejects wildcard or non-ObjectId entries in allowlist
    expect(() =>
      validateEnv(makeTestRawEnv(makeProdTestEnvOverrides(['*'])))
    ).toThrow(/24-character MongoDB ObjectIds/i);

    // Rejects enabling alongside COMMERCIAL_PRICING_APPROVED=true
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { COMMERCIAL_PRICING_APPROVED: 'true' }))
      )
    ).toThrow(/COMMERCIAL_PRICING_APPROVED=true/i);

    // Rejects enabling alongside PRO_CHECKOUT_ENABLED=true
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { PRO_CHECKOUT_ENABLED: 'true' }))
      )
    ).toThrow(/PRO_CHECKOUT_ENABLED must remain false/i);

    // Rejects enabling outside APP_ENV=production
    expect(() =>
      validateEnv(
        makeTestRawEnv(makeProdTestEnvOverrides([sampleId], { APP_ENV: 'staging' }))
      )
    ).toThrow(/only be true when APP_ENV=production/i);

    // When flag is false, rzp_test_* in production is still rejected
    expect(() =>
      validateEnv(
        makeTestRawEnv(
          makeProdTestEnvOverrides([sampleId], { RAZORPAY_PROD_TEST_MODE_ENABLED: 'false' })
        )
      )
    ).toThrow(/Razorpay Test Mode keys/i);
  });

  it('allows only the allowlisted account to see test checkout, create test orders, and verify payments (non-allowlisted gets 403)', async () => {
    const { owner, other, prodTest, razorpayClient } = await seedTwoUsersWithProdApp();

    // Public plans endpoint NEVER exposes test pricing or enables checkout
    const publicPlans = await request(prodTest.app).get('/api/v1/subscriptions/plans');
    expect(publicPlans.status).toBe(200);
    expect(publicPlans.body.data.checkoutEnabled).toBe(false);
    expect(publicPlans.body.data.plans[1].pricePaise).toBeNull();
    expect(publicPlans.body.data.plans[1].priceLabel).toBe('Pricing Pending');
    expect(publicPlans.body.data.plans[1].isPriceConfirmed).toBe(false);

    // Authenticated /subscriptions/current reveals test checkout ONLY to allowlisted owner
    const ownerSub = await request(prodTest.app)
      .get('/api/v1/subscriptions/current')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(ownerSub.status).toBe(200);
    expect(ownerSub.body.data.checkout).toMatchObject({
      enabled: true,
      isProductionTestMode: true,
      mode: 'test',
      proPricePaise: 19900,
      currency: 'INR',
    });

    const otherSub = await request(prodTest.app)
      .get('/api/v1/subscriptions/current')
      .set('Authorization', `Bearer ${other.accessToken}`);
    expect(otherSub.status).toBe(200);
    expect(otherSub.body.data.checkout).toMatchObject({
      enabled: false,
      isProductionTestMode: false,
      mode: null,
      proPricePaise: null,
    });

    // Non-allowlisted user receives 403 on BOTH order creation AND verify endpoint
    const otherOrder = await postMutating(prodTest.app, '/api/v1/payments/orders', {
      accessToken: other.accessToken,
      csrfToken: other.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(otherOrder.status).toBe(403);
    expect(otherOrder.body.error.code).toBe('PROD_TEST_MODE_FORBIDDEN');
    expect(razorpayClient.orders.create).not.toHaveBeenCalled();

    const otherVerify = await postMutating(prodTest.app, '/api/v1/payments/verify', {
      accessToken: other.accessToken,
      csrfToken: other.csrfToken,
      body: {
        razorpayOrderId: 'order_forged',
        razorpayPaymentId: 'pay_forged',
        razorpaySignature: 'sig_forged',
      },
    });
    expect(otherVerify.status).toBe(403);
    expect(otherVerify.body.error.code).toBe('PROD_TEST_MODE_FORBIDDEN');

    // Tampered price rejected cleanly with 400
    const priceTamper = await postMutating(prodTest.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro', amountPaise: 100 },
    });
    expect(priceTamper.status).toBe(400);
    expect(priceTamper.body.error.code).toBe('VALIDATION_ERROR');

    // Allowlisted user creates a test order tagged unmistakably in DB & Razorpay notes
    const ownerOrder = await postMutating(prodTest.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(ownerOrder.status).toBe(201);
    expect(ownerOrder.body.data).toMatchObject({
      amountPaise: 19900,
      currency: 'INR',
      razorpayKeyId: 'rzp_test_prod_restricted',
      environmentMode: 'test',
      isProductionTestMode: true,
    });
    expect(razorpayClient.orders.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 19900,
        currency: 'INR',
        notes: expect.objectContaining({
          userId: owner.user.id,
          environmentMode: 'test',
          productionTestMode: 'true',
        }),
      })
    );

    const { orderId } = ownerOrder.body.data;
    const stored = await Payment.findOne({ razorpayOrderId: orderId });
    expect(stored.environmentMode).toBe('test');
    expect(stored.isProductionTestTransaction).toBe(true);

    // Invalid payment signature rejected with 400
    const badSig = await postMutating(prodTest.app, '/api/v1/payments/verify', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: {
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_prod_test_bad',
        razorpaySignature: 'invalid_sig',
      },
    });
    expect(badSig.status).toBe(400);
    expect(badSig.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // Valid verify + duplicate webhook grants EXACTLY 100 Pro credits once
    const payId = 'pay_prod_test_valid_1';
    const clientSig = signHmacHex(`${orderId}|${payId}`, prodTest.env.RAZORPAY_KEY_SECRET);
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: payId,
            order_id: orderId,
            amount: 19900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const whSig = signHmacHex(webhookPayload, prodTest.env.RAZORPAY_WEBHOOK_SECRET);

    // Reject forged webhook signature
    const badWh = await request(prodTest.app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_prod_test_bad')
      .set('X-Razorpay-Signature', 'forged')
      .send(webhookPayload);
    expect(badWh.status).toBe(400);
    expect(badWh.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    // Client verify + webhook + duplicate webhook replay
    const verifyOk = await postMutating(prodTest.app, '/api/v1/payments/verify', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: {
        razorpayOrderId: orderId,
        razorpayPaymentId: payId,
        razorpaySignature: clientSig,
      },
    });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.data.payment.environmentMode).toBe('test');
    expect(verifyOk.body.data.payment.isProductionTestTransaction).toBe(true);
    expect(verifyOk.body.data.subscription.paymentMode).toBe('test');
    expect(verifyOk.body.data.credits.availableCredits).toBe(100);

    const wh1 = await request(prodTest.app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_prod_test_dup_1')
      .set('X-Razorpay-Signature', whSig)
      .send(webhookPayload);
    expect(wh1.status).toBe(200);

    const wh2 = await request(prodTest.app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_prod_test_dup_1')
      .set('X-Razorpay-Signature', whSig)
      .send(webhookPayload);
    expect(wh2.status).toBe(200);
    expect(wh2.body.deduplicated).toBe(true);

    // Confirm EXACTLY 100 credits, 1 upgrade tx tagged isTestMode=true, 1 active test subscription
    const wallet = await UsageCredit.findOne({ userId: owner.user.id });
    expect(wallet.availableCredits).toBe(100);
    const upgradeTxs = await CreditTransaction.find({ userId: owner.user.id, type: 'plan_upgrade' });
    expect(upgradeTxs).toHaveLength(1);
    expect(upgradeTxs[0].isTestMode).toBe(true);
    expect(upgradeTxs[0].description).toMatch(/^\[TEST MODE\]/);
    const activeSubs = await Subscription.find({ userId: owner.user.id, status: 'active' });
    expect(activeSubs).toHaveLength(1);
    expect(activeSubs[0].paymentMode).toBe('test');
    const whDoc = await WebhookEvent.findOne({ eventId: 'evt_prod_test_dup_1' });
    expect(whDoc.environmentMode).toBe('test');
    expect(whDoc.processingStatus).toBe('processed');
  });

  it('rejects live/non-test/mismatched-amount/non-allowlisted orders in webhook fulfillment and separates test vs live Payment History', async () => {
    const { owner, other, prodTest } = await seedTwoUsersWithProdApp();

    // Seed: (1) owner prod test payment, (2) owner future live payment, (3) non-allowlisted test payment, (4) wrong-price test payment
    await Payment.create([
      {
        userId: owner.user.id,
        planCode: 'pro',
        amountPaise: 19900,
        currency: 'INR',
        environmentMode: 'test',
        isProductionTestTransaction: true,
        razorpayOrderId: 'order_owner_test_sep',
        status: 'captured',
        creditsGranted: 100,
        receiptNumber: 'PIX-TEST-SEP-1',
      },
      {
        userId: owner.user.id,
        planCode: 'pro',
        amountPaise: 19900,
        currency: 'INR',
        environmentMode: 'live',
        isProductionTestTransaction: false,
        razorpayOrderId: 'order_owner_live_sep',
        status: 'created',
        receiptNumber: 'PIX-LIVE-SEP-1',
      },
      {
        userId: other.user.id,
        planCode: 'pro',
        amountPaise: 19900,
        currency: 'INR',
        environmentMode: 'test',
        isProductionTestTransaction: true,
        razorpayOrderId: 'order_other_test_blocked',
        status: 'created',
        receiptNumber: 'PIX-TEST-OTHER-1',
      },
      {
        userId: owner.user.id,
        planCode: 'pro',
        amountPaise: 100,
        currency: 'INR',
        environmentMode: 'test',
        isProductionTestTransaction: true,
        razorpayOrderId: 'order_owner_bad_amount',
        status: 'created',
        receiptNumber: 'PIX-TEST-BADAMT-1',
      },
    ]);

    // Webhook for live order while prod test mode enabled MUST fail terminally without granting credits
    for (const [evtId, orderId, amount] of [
      ['evt_reject_live_order', 'order_owner_live_sep', 19900],
      ['evt_reject_other_user', 'order_other_test_blocked', 19900],
      ['evt_reject_bad_amount', 'order_owner_bad_amount', 100],
    ]) {
      const payload = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: { id: `pay_${evtId}`, order_id: orderId, amount, currency: 'INR', status: 'captured' },
          },
        },
      });
      const sig = signHmacHex(payload, prodTest.env.RAZORPAY_WEBHOOK_SECRET);
      await request(prodTest.app)
        .post('/api/v1/payments/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-event-id', evtId)
        .set('X-Razorpay-Signature', sig)
        .send(payload)
        .expect(200);

      const wh = await WebhookEvent.findOne({ eventId: evtId });
      expect(wh.processingStatus).toBe('failed_terminal');
      const p = await Payment.findOne({ razorpayOrderId: orderId });
      expect(p.creditsGranted).toBe(0);
    }

    // While prod test mode is active, allowlisted owner's default history shows ONLY test records
    const ownerTestHist = await request(prodTest.app)
      .get('/api/v1/payments/history')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(ownerTestHist.status).toBe(200);
    expect(ownerTestHist.body.data.payments).toHaveLength(2);
    expect(ownerTestHist.body.data.payments.every((p) => p.environmentMode === 'test')).toBe(true);
    expect(ownerTestHist.body.data.payments.every((p) => p.isProductionTestTransaction === true)).toBe(true);

    // When test mode is disabled (live mode), test orders are blocked from fulfillment & excluded from live history
    const liveApp = buildTestHarness({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      PORT: '5000',
      PRO_CHECKOUT_ENABLED: 'true',
      COMMERCIAL_PRICING_APPROVED: 'true',
      RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
      RAZORPAY_KEY_ID: 'rzp_live_future_key',
      RAZORPAY_KEY_SECRET: 'live_secret',
      RAZORPAY_WEBHOOK_SECRET: 'live_webhook_secret',
    });

    const liveOwnerHist = await request(liveApp.app)
      .get('/api/v1/payments/history')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(liveOwnerHist.status).toBe(200);
    expect(liveOwnerHist.body.data.payments).toHaveLength(1);
    expect(liveOwnerHist.body.data.payments[0].razorpayOrderId).toBe('order_owner_live_sep');
    expect(liveOwnerHist.body.data.payments[0].environmentMode).toBe('live');

    // Even ?mode=all in production live mode NEVER mixes test transactions into live Payment History
    const liveOwnerHistAll = await request(liveApp.app)
      .get('/api/v1/payments/history?mode=all')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(liveOwnerHistAll.status).toBe(200);
    expect(liveOwnerHistAll.body.data.payments).toHaveLength(1);
    expect(liveOwnerHistAll.body.data.payments[0].environmentMode).toBe('live');

    // Disabling test mode blocks test-order fulfillment via webhook
    const testWebhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_after_disable',
            order_id: 'order_owner_bad_amount',
            amount: 100,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    await request(liveApp.app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_test_after_disable')
      .set('X-Razorpay-Signature', signHmacHex(testWebhookPayload, 'live_webhook_secret'))
      .send(testWebhookPayload)
      .expect(200);
    expect((await WebhookEvent.findOne({ eventId: 'evt_test_after_disable' })).processingStatus).toBe(
      'failed_terminal'
    );
  });

  it('blocks test checkout & rzp_test_* credentials at service layer when test mode flag is false', async () => {
    const { owner } = await seedTwoUsersWithProdApp();

    // Service-level defense in depth if validateEnv were somehow bypassed with rzp_test_* & flag=false
    const bypassedEnv = {
      ...validateEnv(
        makeTestRawEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
          PORT: '5000',
          PRO_CHECKOUT_ENABLED: 'true',
          COMMERCIAL_PRICING_APPROVED: 'true',
          RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
          RAZORPAY_KEY_ID: 'rzp_live_placeholder',
        })
      ),
      RAZORPAY_KEY_ID: 'rzp_test_bypassed_key',
    };
    const svc = createRazorpayService({ env: bypassedEnv, razorpayClient: createMockRazorpay() });
    await expect(svc.createProOrder({ _id: owner.user.id, displayName: 'Owner', email: 'o@x.com' })).rejects.toMatchObject({
      statusCode: 503,
      code: 'PAYMENTS_UNAVAILABLE',
    });

    // Disabling test mode in normal production blocks further test orders
    const disabledApp = buildTestHarness({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      PORT: '5000',
      PRO_CHECKOUT_ENABLED: 'false',
      COMMERCIAL_PRICING_APPROVED: 'false',
      RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
    });
    const blocked = await postMutating(disabledApp.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(blocked.status).toBe(503);
    expect(blocked.body.error.code).toBe('PAYMENTS_UNAVAILABLE');
  });
});
