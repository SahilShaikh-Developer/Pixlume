import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreditTransaction } from '../src/models/CreditTransaction.js';
import { Payment } from '../src/models/Payment.js';
import { Subscription } from '../src/models/Subscription.js';
import { UsageCredit } from '../src/models/UsageCredit.js';
import { User } from '../src/models/User.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import {
  CLEANUP_CONFIRM_TOKEN,
  cleanupUserProdTest,
  inspectUserProdTestCleanup,
  parseCleanupUserIds,
  runProdTestCleanup,
} from '../src/services/prodTestCleanupService.js';
import { parseCliArgs, main as runCleanupCli } from '../src/scripts/cleanupProdTestMode.js';
import {
  buildTestHarness,
  createMockOAuthClient,
  createMockRazorpay,
  loginTestUser,
  resetCollections,
  signHmacHex,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('Production Test-Mode Cleanup CLI & Live Transition Safeguards', () => {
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

  function makeOAuthUsers() {
    return createMockOAuthClient({
      code_owner: {
        sub: 'google-sub-cleanup-owner',
        email: 'owner@pixlume.ai',
        email_verified: true,
        name: 'Owner Test',
        picture: 'https://example.com/owner.png',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      },
      code_live: {
        sub: 'google-sub-cleanup-live',
        email: 'live@pixlume.ai',
        email_verified: true,
        name: 'Live Subscriber',
        picture: 'https://example.com/live.png',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      },
    });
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

  async function seedProdTestPurchase() {
    const oauthClient = makeOAuthUsers();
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
    const liveUser = await loginTestUser(bootstrap.app, 'code_live');

    const prodTestApp = buildTestHarness(
      {
        NODE_ENV: 'production',
        APP_ENV: 'production',
        PORT: '5000',
        PRO_CHECKOUT_ENABLED: 'false',
        COMMERCIAL_PRICING_APPROVED: 'false',
        RAZORPAY_PROD_TEST_MODE_ENABLED: 'true',
        RAZORPAY_PROD_TEST_ALLOWLIST_USER_IDS: owner.user.id,
        RAZORPAY_KEY_ID: 'rzp_test_cleanup_key',
        RAZORPAY_KEY_SECRET: 'cleanup_rzp_secret',
        RAZORPAY_WEBHOOK_SECRET: 'cleanup_wh_secret',
        PRO_PLAN_PRICE_PAISE: '19900',
        PRO_PLAN_MONTHLY_CREDITS: '100',
        FREE_PLAN_MONTHLY_CREDITS: '5',
      },
      { oauthClient, razorpayClient }
    );

    const orderRes = await postMutating(prodTestApp.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(orderRes.status).toBe(201);
    const { orderId } = orderRes.body.data;
    const payId = 'pay_cleanup_test_1';
    const sig = signHmacHex(`${orderId}|${payId}`, 'cleanup_rzp_secret');

    const verifyRes = await postMutating(prodTestApp.app, '/api/v1/payments/verify', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { razorpayOrderId: orderId, razorpayPaymentId: payId, razorpaySignature: sig },
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.credits.availableCredits).toBe(100);

    // Seed a real processed webhook event for the completed test order
    await WebhookEvent.create({
      provider: 'razorpay',
      eventId: 'evt_cleanup_processed_1',
      eventType: 'payment.captured',
      razorpayOrderId: orderId,
      razorpayPaymentId: payId,
      rawBodyHash: 'abc123',
      payloadSnapshot: { event: 'payment.captured' },
      signatureVerified: true,
      environmentMode: 'test',
      processingStatus: 'processed',
      attemptCount: 1,
      processedAt: new Date(),
    });

    // Seed a separate LIVE Pro subscriber whose subscription & payment MUST NEVER be touched
    const livePayment = await Payment.create({
      userId: liveUser.user.id,
      planCode: 'pro',
      amountPaise: 19900,
      currency: 'INR',
      environmentMode: 'live',
      isProductionTestTransaction: false,
      razorpayOrderId: 'order_live_real_1',
      razorpayPaymentId: 'pay_live_real_1',
      status: 'captured',
      creditsGranted: 100,
      receiptNumber: 'PIX-LIVE-REAL-1',
    });
    await Subscription.updateMany(
      { userId: liveUser.user.id, status: 'active' },
      { $set: { status: 'expired', currentPeriodEnd: new Date() } }
    );
    const liveSub = await Subscription.create({
      userId: liveUser.user.id,
      planCode: 'pro',
      status: 'active',
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
      lastPaymentId: livePayment._id,
      paymentMode: 'live',
    });
    await User.updateOne({ _id: liveUser.user.id }, { $set: { activeSubscriptionId: liveSub._id } });
    await UsageCredit.updateOne(
      { userId: liveUser.user.id },
      { $set: { planCode: 'pro', availableCredits: 88, monthlyAllowance: 100 } }
    );

    return { owner, liveUser, liveSub, livePayment, testOrderId: orderId, oauthClient, razorpayClient };
  }

  it('produces an accurate dry-run summary, cleans test Pro -> Free atomically, preserves history, restores 5 credits, and is idempotent', async () => {
    const { owner, testOrderId } = await seedProdTestPurchase();
    const testSubBefore = await Subscription.findOne({ userId: owner.user.id, status: 'active' });
    expect(testSubBefore.planCode).toBe('pro');
    expect(testSubBefore.paymentMode).toBe('test');

    // Dry-run reports all required fields and makes ZERO mutations
    const dryRun = await inspectUserProdTestCleanup(owner.user.id);
    expect(dryRun.eligibleForCleanup).toBe(true);
    expect(dryRun.plannedAction).toBe('EXPIRE_TEST_PRO_AND_RESTORE_FREE');
    expect(dryRun.activeTestSubscriptions).toHaveLength(1);
    expect(dryRun.testPayments).toHaveLength(1);
    expect(dryRun.testPayments[0].razorpayOrderId).toBe(testOrderId);
    expect(dryRun.currentCreditBalance.availableCredits).toBe(100);
    expect(dryRun.pendingTestPayments).toHaveLength(0);
    expect(dryRun.pendingTestWebhooks).toHaveLength(0);

    // DB unchanged after dry-run
    expect((await UsageCredit.findOne({ userId: owner.user.id })).availableCredits).toBe(100);
    expect((await Subscription.findOne({ userId: owner.user.id, status: 'active' })).planCode).toBe('pro');

    // Apply cleanup via explicit service call with disabled test-mode flag
    const applySummary = await runProdTestCleanup({
      userId: owner.user.id,
      apply: true,
      confirmToken: CLEANUP_CONFIRM_TOKEN,
      freeCredits: 5,
      appEnv: 'production',
      prodTestModeEnabled: false,
    });
    expect(applySummary.hasBlockedOrMissing).toBe(false);
    expect(applySummary.users[0].applied).toBe(true);
    expect(applySummary.users[0].result).toBe('cleaned');
    expect(applySummary.users[0].creditDelta).toBe(-95);
    expect(applySummary.users[0].creditTransactionCreated).toBe(true);

    // Verify expired test Pro subscription preserved + new active Free subscription linked
    const expiredTestSub = await Subscription.findById(testSubBefore._id);
    expect(expiredTestSub.status).toBe('expired');
    const activeSubs = await Subscription.find({ userId: owner.user.id, status: 'active' });
    expect(activeSubs).toHaveLength(1);
    expect(activeSubs[0].planCode).toBe('free');
    expect(activeSubs[0].paymentMode).toBeNull();

    const updatedUser = await User.findById(owner.user.id);
    expect(updatedUser.activeSubscriptionId.toString()).toBe(activeSubs[0]._id.toString());

    // Free credit allowance restored to 5
    const wallet = await UsageCredit.findOne({ userId: owner.user.id });
    expect(wallet.planCode).toBe('free');
    expect(wallet.availableCredits).toBe(5);
    expect(wallet.monthlyAllowance).toBe(5);
    expect(wallet.usedCreditsThisPeriod).toBe(0);

    // Auditable immutable ledger entry recorded (-95 delta, balanceAfter 5, isTestMode=true)
    const cleanupTx = await CreditTransaction.findOne({
      userId: owner.user.id,
      idempotencyKey: `prod_test_cleanup:${testSubBefore._id.toString()}`,
    });
    expect(cleanupTx).toBeTruthy();
    expect(cleanupTx.type).toBe('plan_downgrade_expiry');
    expect(cleanupTx.amount).toBe(-95);
    expect(cleanupTx.balanceAfter).toBe(5);
    expect(cleanupTx.isTestMode).toBe(true);
    expect(cleanupTx.description).toMatch(/^\[TEST MODE CLEANUP\]/);

    // Payment history, webhook records, and previous credit transactions are NEVER deleted
    expect(await Payment.countDocuments({ userId: owner.user.id, razorpayOrderId: testOrderId })).toBe(1);
    expect(await WebhookEvent.countDocuments({ eventId: 'evt_cleanup_processed_1' })).toBe(1);
    expect(await CreditTransaction.countDocuments({ userId: owner.user.id, type: 'plan_upgrade' })).toBe(1);

    // Re-running cleanup is strictly idempotent (zero writes, zero duplicate ledger rows)
    const secondRun = await cleanupUserProdTest(owner.user.id, { freeCredits: 5 });
    expect(secondRun.applied).toBe(false);
    expect(secondRun.result).toBe('already_clean');
    expect(
      await CreditTransaction.countDocuments({
        userId: owner.user.id,
        idempotencyKey: `prod_test_cleanup:${testSubBefore._id.toString()}`,
      })
    ).toBe(1);
  });

  it('omits CreditTransaction when balance is already 5 (zero delta) without recording a false +5, preserves Subscription history, and stays idempotent', async () => {
    const { owner, testOrderId } = await seedProdTestPurchase();
    const testSubBefore = await Subscription.findOne({ userId: owner.user.id, status: 'active' });

    // Simulate user having spent 95 test credits so balance is already 5
    await UsageCredit.updateOne(
      { userId: owner.user.id },
      { $set: { availableCredits: 5, usedCreditsThisPeriod: 95 } }
    );
    const txCountBefore = await CreditTransaction.countDocuments({ userId: owner.user.id });

    const outcome = await runProdTestCleanup({
      userId: owner.user.id,
      apply: true,
      confirmToken: CLEANUP_CONFIRM_TOKEN,
      freeCredits: 5,
      appEnv: 'production',
      prodTestModeEnabled: false,
    });

    expect(outcome.hasBlockedOrMissing).toBe(false);
    expect(outcome.users[0].applied).toBe(true);
    expect(outcome.users[0].result).toBe('cleaned');
    expect(outcome.users[0].creditDelta).toBe(0);
    expect(outcome.users[0].creditTransactionCreated).toBe(false);
    expect(outcome.users[0].ledgerTransactionId).toBeNull();
    expect(outcome.users[0].ledgerNote).toMatch(/No credit movement occurred/i);

    // Zero new CreditTransaction rows (no false +5 grant!)
    expect(await CreditTransaction.countDocuments({ userId: owner.user.id })).toBe(txCountBefore);
    expect(
      await CreditTransaction.findOne({
        userId: owner.user.id,
        idempotencyKey: `prod_test_cleanup:${testSubBefore._id.toString()}`,
      })
    ).toBeNull();

    // Subscription audit history preserved + user returned to active Free with 5 credits
    expect((await Subscription.findById(testSubBefore._id)).status).toBe('expired');
    const activeSubs = await Subscription.find({ userId: owner.user.id, status: 'active' });
    expect(activeSubs).toHaveLength(1);
    expect(activeSubs[0].planCode).toBe('free');
    expect((await User.findById(owner.user.id)).activeSubscriptionId.toString()).toBe(
      activeSubs[0]._id.toString()
    );
    const wallet = await UsageCredit.findOne({ userId: owner.user.id });
    expect(wallet.planCode).toBe('free');
    expect(wallet.availableCredits).toBe(5);
    expect(wallet.monthlyAllowance).toBe(5);
    expect(wallet.usedCreditsThisPeriod).toBe(0);
    expect(await Payment.countDocuments({ userId: owner.user.id, razorpayOrderId: testOrderId })).toBe(1);

    // Idempotent second run
    const secondRun = await cleanupUserProdTest(owner.user.id, { freeCredits: 5 });
    expect(secondRun.applied).toBe(false);
    expect(secondRun.result).toBe('already_clean');
    expect(await CreditTransaction.countDocuments({ userId: owner.user.id })).toBe(txCountBefore);
  });

  it('refuses to modify live subscriptions and rejects cleanup when pending test payments or webhooks exist', async () => {
    const { owner, liveUser, liveSub, livePayment, testOrderId } = await seedProdTestPurchase();

    // 1. Live subscriber is strictly protected
    const liveAttempt = await runProdTestCleanup({
      userIds: [liveUser.user.id],
      apply: true,
      confirmToken: CLEANUP_CONFIRM_TOKEN,
      freeCredits: 5,
      appEnv: 'production',
      prodTestModeEnabled: false,
    });
    expect(liveAttempt.hasBlockedOrMissing).toBe(true);
    expect(liveAttempt.users[0].applied).toBe(false);
    expect(liveAttempt.users[0].plannedAction).toBe('PROTECTED_NON_TEST_SUBSCRIPTION');
    expect((await Subscription.findById(liveSub._id)).status).toBe('active');
    expect((await UsageCredit.findOne({ userId: liveUser.user.id })).availableCredits).toBe(88);
    expect(await Payment.countDocuments({ _id: livePayment._id })).toBe(1);

    // 2. Pending test payment blocks cleanup
    const pendingPayment = await Payment.create({
      userId: owner.user.id,
      planCode: 'pro',
      amountPaise: 19900,
      currency: 'INR',
      environmentMode: 'test',
      isProductionTestTransaction: true,
      razorpayOrderId: 'order_pending_test_pay',
      status: 'created',
      creditsGranted: 0,
      receiptNumber: 'PIX-TEST-PENDING-1',
    });
    const blockedByPayment = await cleanupUserProdTest(owner.user.id, { freeCredits: 5 });
    expect(blockedByPayment.applied).toBe(false);
    expect(blockedByPayment.plannedAction).toBe('BLOCKED_PENDING_EVENTS');
    expect(blockedByPayment.pendingTestPayments).toHaveLength(1);
    expect((await UsageCredit.findOne({ userId: owner.user.id })).availableCredits).toBe(100);

    await Payment.deleteOne({ _id: pendingPayment._id });

    // 3. Pending test webhook event blocks cleanup
    await WebhookEvent.create({
      provider: 'razorpay',
      eventId: 'evt_pending_test_wh',
      eventType: 'payment.captured',
      razorpayOrderId: testOrderId,
      razorpayPaymentId: 'pay_cleanup_pending_wh',
      rawBodyHash: 'hash2',
      payloadSnapshot: { event: 'payment.captured' },
      signatureVerified: true,
      environmentMode: 'test',
      processingStatus: 'failed_retryable',
      attemptCount: 1,
    });
    const blockedByWebhook = await cleanupUserProdTest(owner.user.id, { freeCredits: 5 });
    expect(blockedByWebhook.applied).toBe(false);
    expect(blockedByWebhook.plannedAction).toBe('BLOCKED_PENDING_EVENTS');
    expect(blockedByWebhook.pendingTestWebhooks).toHaveLength(1);
    expect((await Subscription.findOne({ userId: owner.user.id, status: 'active' })).planCode).toBe('pro');
  });

  it('blocks purchasing or fulfilling live Pro while an active test subscription remains, and unlocks live Pro only after cleanup', async () => {
    const { owner, oauthClient, razorpayClient } = await seedProdTestPurchase();

    const liveApp = buildTestHarness(
      {
        NODE_ENV: 'production',
        APP_ENV: 'production',
        PORT: '5000',
        PRO_CHECKOUT_ENABLED: 'true',
        COMMERCIAL_PRICING_APPROVED: 'true',
        RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
        RAZORPAY_KEY_ID: 'rzp_live_transition_key',
        RAZORPAY_KEY_SECRET: 'live_transition_secret',
        RAZORPAY_WEBHOOK_SECRET: 'live_transition_wh_secret',
      },
      { oauthClient, razorpayClient }
    );

    // 1. Live order creation blocked with 409 ACTIVE_TEST_SUBSCRIPTION while test Pro is active
    const blockedLiveOrder = await postMutating(liveApp.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(blockedLiveOrder.status).toBe(409);
    expect(blockedLiveOrder.body.error.code).toBe('ACTIVE_TEST_SUBSCRIPTION');

    // 2. Even a pre-existing live order webhook cannot fulfill over an active test Pro subscription
    await Payment.create({
      userId: owner.user.id,
      planCode: 'pro',
      amountPaise: 19900,
      currency: 'INR',
      environmentMode: 'live',
      isProductionTestTransaction: false,
      razorpayOrderId: 'order_live_blocked_by_test',
      status: 'created',
      receiptNumber: 'PIX-LIVE-BLOCKED-1',
    });
    const whBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_live_blocked_by_test',
            order_id: 'order_live_blocked_by_test',
            amount: 19900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    await request(liveApp.app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_live_blocked_by_test')
      .set('X-Razorpay-Signature', signHmacHex(whBody, 'live_transition_wh_secret'))
      .send(whBody)
      .expect(200);
    expect((await WebhookEvent.findOne({ eventId: 'evt_live_blocked_by_test' })).processingStatus).toBe(
      'failed_terminal'
    );

    // 3. After cleanup, user returns to Free (5 credits) and CAN purchase live Pro cleanly
    const cleaned = await cleanupUserProdTest(owner.user.id, { freeCredits: 5 });
    expect(cleaned.result).toBe('cleaned');

    const allowedLiveOrder = await postMutating(liveApp.app, '/api/v1/payments/orders', {
      accessToken: owner.accessToken,
      csrfToken: owner.csrfToken,
      body: { planCode: 'pro' },
    });
    expect(allowedLiveOrder.status).toBe(201);
    expect(allowedLiveOrder.body.data.environmentMode).toBe('live');
    expect(allowedLiveOrder.body.data.isProductionTestMode).toBe(false);
  });

  it('enforces CLI argument validation, confirmation token, APP_ENV=production, and disabled flag before applying writes', async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    const secondId = new mongoose.Types.ObjectId().toString();
    expect(parseCleanupUserIds(validId.toUpperCase())).toBe(validId.toLowerCase());
    expect(parseCliArgs(['--user-id', validId])).toMatchObject({ userId: validId.toLowerCase(), apply: false });
    expect(parseCliArgs(['--user-ids', validId])).toMatchObject({ userId: validId.toLowerCase(), apply: false });
    expect(() => parseCleanupUserIds('')).toThrow(/Exactly one explicit MongoDB User ID/i);
    expect(() => parseCleanupUserIds(`${validId},${secondId}`)).toThrow(/Multiple User IDs/i);
    expect(() => parseCleanupUserIds(`${validId},${validId}`)).toThrow(/Multiple User IDs/i);
    expect(() => parseCleanupUserIds([validId, secondId])).toThrow(/Multiple User IDs/i);
    expect(() => parseCliArgs(['--user-id', validId, '--user-id', secondId])).toThrow(/only once/i);
    expect(() => parseCliArgs(['--user-ids', validId, '--user-id', secondId])).toThrow(/only once/i);
    expect(() => parseCleanupUserIds('*')).toThrow(/Invalid MongoDB ObjectId/i);
    expect(() => parseCleanupUserIds('owner@pixlume.ai')).toThrow(/Invalid MongoDB ObjectId/i);
    expect(() => parseCliArgs(['--user-id', validId, '--unknown'])).toThrow(/Unknown argument/i);

    // Multiple user IDs are rejected BEFORE mongoose.connect is ever called
    const connectSpy = vi.spyOn(mongoose, 'connect');
    try {
      await expect(
        runCleanupCli(['--user-ids', `${validId},${secondId}`], {
          MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
          APP_ENV: 'production',
          RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
        })
      ).rejects.toThrow(/Multiple User IDs/i);
      await expect(
        runCleanupCli(['--user-id', validId, '--user-id', secondId], {
          MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
          APP_ENV: 'production',
          RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
        })
      ).rejects.toThrow(/only once/i);
      await expect(
        runProdTestCleanup({
          userIds: [validId, secondId],
          appEnv: 'production',
          prodTestModeEnabled: false,
        })
      ).rejects.toThrow(/Multiple User IDs/i);
      expect(connectSpy).not.toHaveBeenCalled();
    } finally {
      connectSpy.mockRestore();
    }

    await expect(
      runCleanupCli(['--user-id', validId, '--apply'], {
        MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
        APP_ENV: 'production',
        RAZORPAY_PROD_TEST_MODE_ENABLED: 'false',
      })
    ).rejects.toThrow(/CLEANUP_CONFIRMATION_REQUIRED/i);

    await expect(
      runCleanupCli(
        ['--user-id', validId, '--apply', `--confirm=${CLEANUP_CONFIRM_TOKEN}`],
        {
          MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
          APP_ENV: 'production',
          RAZORPAY_PROD_TEST_MODE_ENABLED: 'true',
        }
      )
    ).rejects.toThrow(/CLEANUP_FLAG_ACTIVE/i);

    await expect(
      runCleanupCli(['--user-id', validId], {
        MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
        APP_ENV: 'staging',
      })
    ).rejects.toThrow(/CLEANUP_ENV_GUARD/i);
  });
});
