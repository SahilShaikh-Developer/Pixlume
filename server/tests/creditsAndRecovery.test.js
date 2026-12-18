import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CreditTransaction } from '../src/models/CreditTransaction.js';
import { Image } from '../src/models/Image.js';
import { Payment } from '../src/models/Payment.js';
import { ProcessingOperation } from '../src/models/ProcessingOperation.js';
import { Subscription } from '../src/models/Subscription.js';
import { UsageCredit } from '../src/models/UsageCredit.js';
import { User } from '../src/models/User.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import {
  deductCreditsForOperation,
  refundCreditsOnFailure,
  syncSubscriptionAndCredits,
} from '../src/services/creditService.js';
import {
  buildTestHarness,
  createMockFetch,
  loginTestUser,
  PNG_SAMPLE_BUFFER,
  resetCollections,
  signHmacHex,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('Bidirectional Subscriptions, Immutable Ledger, Concurrency & Durable Recovery Worker', () => {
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

  it('executes BOTH Free -> Pro 7-step TX AND Expired Pro -> Free 6-step TX preserving active partial unique index', async () => {
    const { app, env, services } = buildTestHarness();
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);

    // Create Pro Order & Verify Client Checkout -> 7-Step TX
    const orderRes = await agent
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ planCode: 'pro' });
    expect(orderRes.status).toBe(201);
    const { orderId } = orderRes.body.data;

    const rzpPaymentId = 'pay_test_7step_001';
    const sig = signHmacHex(`${orderId}|${rzpPaymentId}`, env.RAZORPAY_KEY_SECRET);

    const verifyRes = await agent
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.subscription.planCode).toBe('pro');
    expect(verifyRes.body.data.credits.availableCredits).toBe(100);

    // Verify exact 7-step outcomes in DB
    const userDoc = await User.findById(user.id);
    const activeSubs = await Subscription.find({ userId: user.id, status: 'active' });
    const expiredSubs = await Subscription.find({ userId: user.id, status: 'expired' });
    const paymentDoc = await Payment.findOne({ razorpayOrderId: orderId });
    const upgradeTx = await CreditTransaction.findOne({ userId: user.id, type: 'plan_upgrade' });

    expect(activeSubs).toHaveLength(1);
    expect(activeSubs[0].planCode).toBe('pro');
    expect(expiredSubs).toHaveLength(1);
    expect(expiredSubs[0].planCode).toBe('free');
    expect(userDoc.activeSubscriptionId.toString()).toBe(activeSubs[0]._id.toString());
    expect(paymentDoc.subscriptionId.toString()).toBe(activeSubs[0]._id.toString());
    expect(paymentDoc.creditsGranted).toBe(100);
    expect(upgradeTx.amount).toBe(100);

    // Simulate Pro period expiry -> Expired-Pro-to-Free 6-step TX via syncSubscriptionAndCredits
    activeSubs[0].currentPeriodEnd = new Date(Date.now() - 60_000);
    await activeSubs[0].save();

    const synced = await syncSubscriptionAndCredits(user.id, env);
    expect(synced.subscription.planCode).toBe('free');
    expect(synced.subscription.status).toBe('active');
    expect(synced.credits.availableCredits).toBe(5);

    const activeAfterDowngrade = await Subscription.find({ userId: user.id, status: 'active' });
    const expiredAfterDowngrade = await Subscription.find({ userId: user.id, status: 'expired' });
    const updatedUser = await User.findById(user.id);
    const downgradeTx = await CreditTransaction.findOne({
      userId: user.id,
      type: 'plan_downgrade_expiry',
    });

    expect(activeAfterDowngrade).toHaveLength(1);
    expect(expiredAfterDowngrade).toHaveLength(2); // original free + expired pro
    expect(updatedUser.activeSubscriptionId.toString()).toBe(activeAfterDowngrade[0]._id.toString());
    expect(downgradeTx.amount).toBe(5);
    expect(services.razorpayService).toBeTruthy();
  });

  it('enforces atomic $gte concurrency credit deduction and immutable CreditTransaction audit ledger', async () => {
    const { app } = buildTestHarness();
    const { user } = await loginTestUser(app);

    await UsageCredit.updateOne({ userId: user.id }, { $set: { availableCredits: 1 } });

    const runDebit = async (label) => {
      const session = await mongoose.startSession();
      try {
        let out;
        await session.withTransaction(async () => {
          out = await deductCreditsForOperation(
            {
              userId: user.id,
              cost: 1,
              operationDocId: new mongoose.Types.ObjectId(),
              description: `Concurrent op ${label}`,
            },
            session
          );
        });
        return { ok: true, out };
      } catch (err) {
        return { ok: false, code: err.code };
      } finally {
        await session.endSession();
      }
    };

    const [a, b] = await Promise.all([runDebit('A'), runDebit('B')]);
    const outcomes = [a, b];
    expect(outcomes.filter((x) => x.ok)).toHaveLength(1);
    expect(outcomes.filter((x) => !x.ok && x.code === 'INSUFFICIENT_CREDITS')).toHaveLength(1);

    // Immutability check on CreditTransaction
    await expect(
      CreditTransaction.updateOne({ userId: user.id }, { $set: { amount: 999 } })
    ).rejects.toThrow(/IMMUTABLE_LEDGER_VIOLATION/i);
    await expect(CreditTransaction.deleteMany({ userId: user.id })).rejects.toThrow(
      /IMMUTABLE_LEDGER_VIOLATION/i
    );
  });

  it('recovers all ProcessingOperation crash scenarios and stalled webhooks via recoveryWorker', async () => {
    const { app, env, recoveryWorker, mocks } = buildTestHarness();
    const { user } = await loginTestUser(app);
    const uid = new mongoose.Types.ObjectId(user.id);

    const srcImage = await Image.create({
      ownerId: uid,
      assetRole: 'original',
      processingType: 'upload',
      originalFilename: 'studio.png',
      cloudinaryPublicId: `pixlume/test/users/${user.id}/originals/src_1`,
      secureUrl: 'https://res.cloudinary.com/test-cloud/image/upload/src_1.png',
      thumbnailUrl: 'https://res.cloudinary.com/test-cloud/image/upload/src_1.png',
      format: 'png',
      mimeType: 'image/png',
      bytes: 500_000,
      width: 1200,
      height: 900,
    });

    const pastLease = new Date(Date.now() - 10_000);

    // Scenario 1–4: credit_deducted, provider_called, provider_completed (lost buffer), refund_pending
    for (const [idx, status] of [
      'credit_deducted',
      'provider_called',
      'provider_completed',
      'refund_pending',
    ].entries()) {
      const opId = new mongoose.Types.ObjectId();
      await UsageCredit.updateOne({ userId: uid }, { $inc: { availableCredits: -1 } });
      const dedTx = await CreditTransaction.create({
        userId: uid,
        operationId: opId,
        type: 'debit',
        operation: 'background_removal',
        amount: -1,
        balanceAfter: 4 - idx,
        idempotencyKey: `deduct:${opId.toString()}`,
        description: `Simulated crash at ${status}`,
      });

      await ProcessingOperation.create({
        _id: opId,
        operationId: crypto.randomUUID(),
        userId: uid,
        sourceImageId: srcImage._id,
        requestKey: `crash-${status}`,
        creditCost: 1,
        debitTransactionId: dedTx._id,
        processedPublicId: `pixlume/test/users/${user.id}/processed/bgr-${opId}`,
        status,
        leaseOwner: 'dead-worker',
        leaseExpiresAt: pastLease,
        nextAttemptAt: pastLease,
      });
    }

    // Scenario 5: Crash at cloudinary_persisted (Cloudinary asset already uploaded cleanly!)
    const persistedOpId = new mongoose.Types.ObjectId();
    const persistedPublicId = `pixlume/test/users/${user.id}/processed/bgr-${persistedOpId}`;
    mocks.cloudinary._resources.set(persistedPublicId, {
      public_id: persistedPublicId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${persistedPublicId}.png`,
      format: 'png',
      bytes: 320_000,
      width: 1200,
      height: 900,
      has_alpha: true,
    });
    await ProcessingOperation.create({
      _id: persistedOpId,
      operationId: crypto.randomUUID(),
      userId: uid,
      sourceImageId: srcImage._id,
      requestKey: 'crash-cloudinary_persisted',
      creditCost: 1,
      processedPublicId: persistedPublicId,
      status: 'cloudinary_persisted',
      leaseOwner: 'dead-worker',
      leaseExpiresAt: pastLease,
      nextAttemptAt: pastLease,
    });

    // Interrupted WebhookEvent (persisted 'received', never finished before crash)
    const pendingOrder = await Payment.create({
      userId: uid,
      planCode: 'pro',
      amountPaise: 19900,
      currency: 'INR',
      razorpayOrderId: 'order_interrupted_001',
      receiptNumber: 'PIX-INT-001',
      status: 'created',
    });
    await WebhookEvent.create({
      provider: 'razorpay',
      eventId: 'evt_interrupted_001',
      eventType: 'payment.captured',
      razorpayOrderId: pendingOrder.razorpayOrderId,
      razorpayPaymentId: 'pay_interrupted_001',
      rawBodyHash: 'abc',
      payloadSnapshot: {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: { id: 'pay_interrupted_001', order_id: 'order_interrupted_001' },
          },
        },
      },
      signatureVerified: true,
      processingStatus: 'received',
      leaseExpiresAt: pastLease,
      nextAttemptAt: pastLease,
    });

    const sweep = await recoveryWorker.sweepOnce(new Date());
    expect(sweep.operations).toHaveLength(5);
    expect(sweep.webhooks).toHaveLength(1);

    // First 4 crashed ops refunded cleanly without double refund; 5th op finalized Image cleanly
    const ops = await ProcessingOperation.find({ userId: uid });
    expect(ops.filter((o) => o.status === 'refunded')).toHaveLength(4);
    expect(ops.find((o) => o._id.equals(persistedOpId)).status).toBe('completed');

    // Second sweep does nothing (zero duplicate refunds)
    const sweepAgain = await recoveryWorker.sweepOnce(new Date());
    expect(sweepAgain.operations).toHaveLength(0);
    expect(await CreditTransaction.countDocuments({ userId: uid, type: 'refund_on_failure' })).toBe(4);

    // Stalled webhook reconciled cleanly to Pro without relying on Razorpay redelivery
    const finalSub = await Subscription.findOne({ userId: uid, status: 'active' });
    const evtAfter = await WebhookEvent.findOne({ eventId: 'evt_interrupted_001' });
    expect(finalSub.planCode).toBe('pro');
    expect(evtAfter.processingStatus).toBe('processed');
    expect(env.PRO_PLAN_MONTHLY_CREDITS).toBe(100);
  });

  it('refunds full multi-credit cost accurately, prevents slow HTTP lease-loss double persistence, and isolates per-item sweep failures', async () => {
    // 1. Multi-credit debit + refund (cost = 2) restores availableCredits AND period/lifetime counters
    const customEnvHarness = buildTestHarness({ CREDIT_COST_BG_REMOVAL: '2' });
    const { user } = await loginTestUser(customEnvHarness.app);
    const uid = new mongoose.Types.ObjectId(user.id);
    const opIdCost2 = new mongoose.Types.ObjectId();

    const s1 = await mongoose.startSession();
    await s1.withTransaction(async () => {
      await deductCreditsForOperation(
        {
          userId: uid,
          cost: 2,
          operation: 'background_removal',
          operationDocId: opIdCost2,
          description: 'Cost-2 test debit',
        },
        s1
      );
    });
    await s1.endSession();

    const afterDebit = await UsageCredit.findOne({ userId: uid });
    expect(afterDebit.availableCredits).toBe(3);
    expect(afterDebit.usedCreditsThisPeriod).toBe(2);
    expect(afterDebit.lifetimeCreditsUsed).toBe(2);

    await refundCreditsOnFailure({
      userId: uid,
      cost: 2,
      operationDocId: opIdCost2,
      reason: 'Cost-2 refund check',
    });

    const afterRefund = await UsageCredit.findOne({ userId: uid });
    expect(afterRefund.availableCredits).toBe(5);
    expect(afterRefund.usedCreditsThisPeriod).toBe(0);
    expect(afterRefund.lifetimeCreditsUsed).toBe(0);

    // 2. Lease-fencing: slow ClearBackdrop HTTP call whose lease is expired & refunded by recoveryWorker
    await resetCollections();
    let releaseProvider;
    const providerEntered = new Promise((resolve) => {
      releaseProvider = resolve;
    });

    let resolveProviderOutput;
    const fetchImpl = createMockFetch({
      clearBackdropHandler: async () => {
        releaseProvider();
        await new Promise((r) => {
          resolveProviderOutput = r;
        });
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/png' }),
          arrayBuffer: async () => PNG_SAMPLE_BUFFER,
        };
      },
    });

    const harness = buildTestHarness({ OPERATION_LEASE_TTL_MS: '2000' }, { fetchImpl });
    const login = await loginTestUser(harness.app);
    const imgPubId = `pixlume/test/users/${login.user.id}/originals/src_race`;
    harness.mocks.cloudinary._resources.set(imgPubId, {
      public_id: imgPubId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${imgPubId}.png`,
      format: 'png',
      bytes: 400_000,
      width: 1000,
      height: 800,
    });
    const srcImg = await Image.create({
      ownerId: login.user.id,
      assetRole: 'original',
      processingType: 'upload',
      originalFilename: 'race.png',
      cloudinaryPublicId: imgPubId,
      secureUrl: `https://res.cloudinary.com/test-cloud/image/upload/${imgPubId}.png`,
      thumbnailUrl: `https://res.cloudinary.com/test-cloud/image/upload/${imgPubId}.png`,
      format: 'png',
      mimeType: 'image/png',
      bytes: 400_000,
      width: 1000,
      height: 800,
    });

    const httpReqPromise = login.agent
      .post('/api/v1/ai/remove-background')
      .set('Authorization', `Bearer ${login.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', login.csrfToken)
      .send({ imageId: srcImg._id.toString(), idempotencyKey: 'lease_race_key' })
      .then((res) => res);

    await providerEntered;
    // Expire lease in DB & run recoveryWorker before ClearBackdrop resolves
    await ProcessingOperation.updateOne(
      { userId: login.user.id, requestKey: 'lease_race_key' },
      { $set: { leaseExpiresAt: new Date(Date.now() - 5000), nextAttemptAt: new Date(Date.now() - 5000) } }
    );
    const sweepRes = await harness.recoveryWorker.sweepOnce(new Date());
    expect(sweepRes.operations[0].outcome).toBe('refunded');

    resolveProviderOutput();
    const httpRes = await httpReqPromise;
    expect(httpRes.status).toBe(409);
    expect(httpRes.body.error.code).toBe('OPERATION_LEASE_LOST');
    expect((await UsageCredit.findOne({ userId: login.user.id })).availableCredits).toBe(5);
    expect(await Image.countDocuments({ ownerId: login.user.id, assetRole: 'processed' })).toBe(0);

    // 3. Batch sweep error isolation: throwing on opA does not abort opB recovery
    const opA = new mongoose.Types.ObjectId();
    const opB = new mongoose.Types.ObjectId();
    await UsageCredit.updateOne({ userId: login.user.id }, { $inc: { availableCredits: -2 } });
    for (const [idx, oid] of [opA, opB].entries()) {
      await CreditTransaction.create({
        userId: login.user.id,
        operationId: oid,
        type: 'debit',
        operation: 'background_removal',
        amount: -1,
        balanceAfter: 4 - idx,
        idempotencyKey: `deduct:${oid.toString()}`,
        description: 'Batch isolation debit',
      });
      await ProcessingOperation.create({
        _id: oid,
        operationId: crypto.randomUUID(),
        userId: login.user.id,
        sourceImageId: srcImg._id,
        requestKey: `batch_${idx}`,
        creditCost: 1,
        processedPublicId: `pixlume/test/users/${login.user.id}/processed/batch_${idx}`,
        status: 'credit_deducted',
        leaseExpiresAt: new Date(Date.now() - 5000),
        nextAttemptAt: new Date(Date.now() - 5000),
      });
    }

    const origResource = harness.mocks.cloudinary.api.resource;
    let failedOnce = false;
    harness.mocks.cloudinary.api.resource = async (pubId) => {
      if (!failedOnce && pubId.endsWith('batch_0')) {
        failedOnce = true;
        throw new Error('TRANSIENT_CLOUDINARY_502');
      }
      return origResource(pubId);
    };

    const batchSweep = await harness.recoveryWorker.sweepOnce(new Date());
    expect(batchSweep.operations).toHaveLength(2);
    expect(batchSweep.operations.some((o) => o.outcome === 'refunded')).toBe(true);
    expect(batchSweep.operations.some((o) => o.outcome === 'retry_scheduled')).toBe(true);
  });
});
