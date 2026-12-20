import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import mongoose from 'mongoose';
import { getPlansConfig, isProdTestModeActive, isUserInProdTestAllowlist } from '../config/plans.js';
import { CreditTransaction } from '../models/CreditTransaction.js';
import { Payment } from '../models/Payment.js';
import { Subscription } from '../models/Subscription.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { User } from '../models/User.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { AppError } from '../utils/errors.js';
import { safeTimingEqual, sha256Hex } from '../utils/sanitize.js';
import { addDays, syncSubscriptionAndCredits } from './creditService.js';

export function createRazorpayService({ env, razorpayClient = null } = {}) {
  const hasRazorpayCredentials = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const client =
    razorpayClient ||
    (hasRazorpayCredentials
      ? new Razorpay({
          key_id: env.RAZORPAY_KEY_ID,
          key_secret: env.RAZORPAY_KEY_SECRET,
        })
      : null);

  function computeHmacHex(payload, secret) {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  function getCheckoutAccessForUser(userId) {
    if (isProdTestModeActive(env)) {
      if (isUserInProdTestAllowlist(userId, env)) {
        return {
          enabled: true,
          isProductionTestMode: true,
          mode: 'test',
          proPricePaise: env.PRO_PLAN_PRICE_PAISE,
          proPriceLabel: `₹${Math.round(env.PRO_PLAN_PRICE_PAISE / 100)}`,
          currency: env.PRO_PLAN_CURRENCY,
        };
      }
      return {
        enabled: false,
        isProductionTestMode: false,
        mode: null,
        proPricePaise: null,
        proPriceLabel: null,
        currency: env.PRO_PLAN_CURRENCY,
      };
    }

    const cfg = getPlansConfig(env);
    if (env.APP_ENV === 'production') {
      return {
        enabled: Boolean(cfg.checkoutEnabled),
        isProductionTestMode: false,
        mode: cfg.checkoutEnabled ? 'live' : null,
        proPricePaise: cfg.pro.pricePaise,
        proPriceLabel: cfg.pro.priceLabel,
        currency: env.PRO_PLAN_CURRENCY,
      };
    }

    return {
      enabled: Boolean(cfg.checkoutEnabled),
      isProductionTestMode: false,
      mode: env.RAZORPAY_KEY_ID.startsWith('rzp_live_') ? 'live' : 'test',
      proPricePaise: cfg.pro.pricePaise,
      proPriceLabel: cfg.pro.priceLabel,
      currency: env.PRO_PLAN_CURRENCY,
    };
  }

  function getPlansPublicCatalog() {
    const cfg = getPlansConfig(env);
    return {
      checkoutEnabled: cfg.checkoutEnabled,
      plans: [cfg.free, cfg.pro],
    };
  }

  async function getCurrentSubscription(userId) {
    const { subscription } = await syncSubscriptionAndCredits(userId, env);
    return {
      subscription: {
        id: subscription._id.toString(),
        planCode: subscription.planCode,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        paymentMode: subscription.paymentMode || null,
        manualRenewalOnly: true,
      },
      checkout: getCheckoutAccessForUser(userId),
    };
  }

  async function createProOrder(userDoc) {
    const prodTestActive = isProdTestModeActive(env);
    if (env.APP_ENV === 'production') {
      if (env.RAZORPAY_PROD_TEST_MODE_ENABLED) {
        if (!prodTestActive || !client || !env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
          throw new AppError(
            503,
            'PAYMENTS_UNAVAILABLE',
            'Production test checkout is currently unavailable or misconfigured.'
          );
        }
        if (!isUserInProdTestAllowlist(userDoc._id, env)) {
          throw new AppError(
            403,
            'PROD_TEST_MODE_FORBIDDEN',
            'Production test-mode checkout is restricted to allowlisted accounts.'
          );
        }
      } else {
        if (env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
          throw new AppError(
            503,
            'PAYMENTS_UNAVAILABLE',
            'Razorpay Test Mode keys cannot activate production checkout.'
          );
        }
        const cfg = getPlansConfig(env);
        if (!cfg.checkoutEnabled || !client) {
          throw new AppError(
            503,
            'PAYMENTS_UNAVAILABLE',
            'Pro checkout is currently unavailable pending commercial pricing & live key activation.'
          );
        }
      }
    } else {
      const cfg = getPlansConfig(env);
      if (!cfg.checkoutEnabled || !client) {
        throw new AppError(
          503,
          'PAYMENTS_UNAVAILABLE',
          'Pro checkout is currently unavailable pending commercial pricing & live key activation.'
        );
      }
    }

    const { subscription } = await syncSubscriptionAndCredits(userDoc._id, env);
    if (subscription.planCode === 'pro' && subscription.status === 'active') {
      if (env.APP_ENV === 'production' && !prodTestActive) {
        let isTestPro = subscription.paymentMode === 'test';
        if (!isTestPro && subscription.paymentMode === null && subscription.lastPaymentId) {
          const lastPay = await Payment.findById(subscription.lastPaymentId)
            .select('environmentMode isProductionTestTransaction')
            .lean();
          isTestPro = Boolean(
            lastPay &&
              (lastPay.environmentMode === 'test' || lastPay.isProductionTestTransaction)
          );
        }
        if (isTestPro) {
          throw new AppError(
            409,
            'ACTIVE_TEST_SUBSCRIPTION',
            'Active production test-mode Pro subscription must be cleaned up before purchasing a live Pro pass.'
          );
        }
      }
      if (
        subscription.currentPeriodEnd &&
        subscription.currentPeriodEnd.getTime() > Date.now()
      ) {
        throw new AppError(409, 'ALREADY_SUBSCRIBED', 'User already has an active 30-day Pro pass.');
      }
    }

    const isProdTestMode = prodTestActive;
    const envMode = isProdTestMode
      ? 'test'
      : env.RAZORPAY_KEY_ID.startsWith('rzp_live_')
        ? 'live'
        : 'test';

    const receiptNumber = `PIX-${isProdTestMode ? 'TEST-' : ''}${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    let order;
    try {
      order = await client.orders.create({
        amount: env.PRO_PLAN_PRICE_PAISE,
        currency: env.PRO_PLAN_CURRENCY,
        receipt: receiptNumber,
        notes: {
          userId: userDoc._id.toString(),
          planCode: 'pro',
          environmentMode: envMode,
          productionTestMode: String(isProdTestMode),
        },
      });
    } catch {
      throw new AppError(502, 'RAZORPAY_ORDER_FAILED', 'Unable to initialize Razorpay order.');
    }

    const payment = await Payment.create({
      userId: userDoc._id,
      planCode: 'pro',
      grantedPeriodDays: 30,
      amountPaise: env.PRO_PLAN_PRICE_PAISE,
      currency: env.PRO_PLAN_CURRENCY,
      provider: 'razorpay',
      environmentMode: envMode,
      isProductionTestTransaction: isProdTestMode,
      razorpayOrderId: order.id,
      status: 'created',
      receiptNumber,
    });

    return {
      paymentId: payment._id.toString(),
      orderId: order.id,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
      razorpayKeyId: env.RAZORPAY_KEY_ID,
      environmentMode: envMode,
      isProductionTestMode: isProdTestMode,
      prefill: {
        name: userDoc.displayName,
        email: userDoc.email,
      },
    };
  }

  /**
   * Exact 7-Step Pro Upgrade MongoDB Transaction (`withTransaction`):
   * 1. Verify captured payment & idempotency (`creditsGranted === 0`).
   * 2. Expire existing active Free subscription FIRST (preserving active unique index).
   * 3. Create new active Pro subscription (30-day period).
   * 4. Update User.activeSubscriptionId to new Pro subscription.
   * 5. Update UsageCredit to configured Pro allowance.
   * 6. Insert immutable `plan_upgrade` CreditTransaction ledger entry.
   * 7. Link Payment.subscriptionId and mark payment captured + creditsGranted.
   */
  async function fulfillCapturedPayment({
    razorpayOrderId,
    razorpayPaymentId,
    userIdFilter = null,
    clientVerified = false,
    webhookVerified = false,
    expectedAmountPaise = null,
    expectedCurrency = null,
  }) {
    const session = await mongoose.startSession();
    let result;

    try {
      await session.withTransaction(async () => {
        const now = new Date();
        const proCredits = env.PRO_PLAN_MONTHLY_CREDITS;

        // Step 1: Verify Payment existence, ownership (if client call), & business-level idempotency
        const query = userIdFilter
          ? { razorpayOrderId, userId: userIdFilter }
          : { razorpayOrderId };
        const payment = await Payment.findOne(query).session(session);
        if (!payment) {
          throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found.');
        }

        if (env.APP_ENV === 'production') {
          if (env.RAZORPAY_PROD_TEST_MODE_ENABLED) {
            if (!isProdTestModeActive(env)) {
              throw new AppError(
                503,
                'PAYMENTS_UNAVAILABLE',
                'Production test-mode configuration is invalid or disabled.'
              );
            }
            if (payment.environmentMode !== 'test' || !payment.isProductionTestTransaction) {
              throw new AppError(
                403,
                'PAYMENT_MODE_MISMATCH',
                'Only stored production test-mode orders may be fulfilled while production test mode is enabled.'
              );
            }
            if (!isUserInProdTestAllowlist(payment.userId, env)) {
              throw new AppError(
                403,
                'PROD_TEST_MODE_FORBIDDEN',
                'Account is not allowlisted for production test-mode payments.'
              );
            }
            if (
              payment.amountPaise !== env.PRO_PLAN_PRICE_PAISE ||
              payment.currency !== env.PRO_PLAN_CURRENCY
            ) {
              throw new AppError(
                400,
                'PAYMENT_AMOUNT_MISMATCH',
                'Stored test order amount or currency does not match configured test Pro price.'
              );
            }
          } else if (payment.environmentMode !== 'live' || payment.isProductionTestTransaction) {
            throw new AppError(
              403,
              'PAYMENT_MODE_MISMATCH',
              'Test-mode orders cannot be fulfilled in production live mode.'
            );
          }
        }

        if (
          expectedAmountPaise !== null &&
          expectedAmountPaise !== undefined &&
          Number(expectedAmountPaise) !== payment.amountPaise
        ) {
          throw new AppError(
            400,
            'PAYMENT_AMOUNT_MISMATCH',
            'Payment amount does not match stored order amount.'
          );
        }
        if (
          expectedCurrency &&
          String(expectedCurrency).toUpperCase() !== payment.currency
        ) {
          throw new AppError(
            400,
            'PAYMENT_AMOUNT_MISMATCH',
            'Payment currency does not match stored order currency.'
          );
        }

        if (clientVerified) payment.clientSignatureVerified = true;
        if (webhookVerified) payment.webhookVerified = true;
        if (razorpayPaymentId && !payment.razorpayPaymentId) {
          payment.razorpayPaymentId = razorpayPaymentId;
        }

        if (payment.creditsGranted > 0) {
          await payment.save({ session });
          const sub = await Subscription.findById(payment.subscriptionId).session(session);
          const wallet = await UsageCredit.findOne({ userId: payment.userId }).session(session);
          result = { payment, subscription: sub, credits: wallet, alreadyFulfilled: true };
          return;
        }

        const periodStart = now;
        const periodEnd = addDays(now, payment.grantedPeriodDays || 30);

        // Step 2: Refuse live fulfillment if an active production test Pro subscription remains uncleaned
        if (env.APP_ENV === 'production' && !env.RAZORPAY_PROD_TEST_MODE_ENABLED) {
          const currentActive = await Subscription.findOne({
            userId: payment.userId,
            status: 'active',
          }).session(session);
          if (currentActive && currentActive.planCode === 'pro') {
            let isTestPro = currentActive.paymentMode === 'test';
            if (!isTestPro && currentActive.paymentMode === null && currentActive.lastPaymentId) {
              const lastPay = await Payment.findById(currentActive.lastPaymentId)
                .select('environmentMode isProductionTestTransaction')
                .session(session)
                .lean();
              isTestPro = Boolean(
                lastPay &&
                  (lastPay.environmentMode === 'test' || lastPay.isProductionTestTransaction)
              );
            }
            if (isTestPro) {
              throw new AppError(
                409,
                'ACTIVE_TEST_SUBSCRIPTION',
                'Active production test-mode Pro subscription must be cleaned up before fulfilling a live Pro pass.'
              );
            }
          }
        }

        // Step 3: Expire existing active Free subscription FIRST (preserving partial active unique index)
        await Subscription.updateMany(
          { userId: payment.userId, status: 'active' },
          { $set: { status: 'expired', currentPeriodEnd: now } },
          { session }
        );

        // Step 3: Create new active Pro subscription with 30-day period
        const [proSub] = await Subscription.create(
          [
            {
              userId: payment.userId,
              planCode: 'pro',
              status: 'active',
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              lastPaymentId: payment._id,
              paymentMode: payment.environmentMode,
            },
          ],
          { session }
        );

        // Step 4: Update User.activeSubscriptionId
        await User.updateOne(
          { _id: payment.userId },
          { $set: { activeSubscriptionId: proSub._id } },
          { session }
        );

        // Step 5: Update UsageCredit to configured Pro allowance
        const updatedWallet = await UsageCredit.findOneAndUpdate(
          { userId: payment.userId },
          {
            $set: {
              planCode: 'pro',
              availableCredits: proCredits,
              monthlyAllowance: proCredits,
              usedCreditsThisPeriod: 0,
              periodStart,
              periodEnd,
            },
          },
          { returnDocument: 'after', session }
        );

        // Step 6: Create immutable CreditTransaction ledger entry
        const isTestTx = payment.environmentMode === 'test';
        await CreditTransaction.create(
          [
            {
              userId: payment.userId,
              paymentId: payment._id,
              type: 'plan_upgrade',
              operation: 'plan_allocation',
              amount: proCredits,
              balanceAfter: updatedWallet.availableCredits,
              idempotencyKey: `upgrade:${payment._id.toString()}`,
              isTestMode: isTestTx,
              description: isTestTx
                ? `[TEST MODE] Pro 30-Day Pass Activated (${proCredits} credits, No Real Payment)`
                : `Pro 30-Day Pass Activated (${proCredits} credits, Manual Renewal)`,
              createdAt: now,
            },
          ],
          { session }
        );

        // Step 7: Link Payment.subscriptionId and capture payment metadata
        payment.subscriptionId = proSub._id;
        payment.status = 'captured';
        payment.creditsGranted = proCredits;
        payment.creditsGrantedAt = now;
        payment.periodStart = periodStart;
        payment.periodEnd = periodEnd;
        await payment.save({ session });

        result = { payment, subscription: proSub, credits: updatedWallet, alreadyFulfilled: false };
      });
    } finally {
      await session.endSession();
    }

    return result;
  }

  async function verifyClientCheckout({ userId, razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    if (env.APP_ENV === 'production') {
      if (env.RAZORPAY_PROD_TEST_MODE_ENABLED) {
        if (!isProdTestModeActive(env) || !env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
          throw new AppError(
            503,
            'PAYMENTS_UNAVAILABLE',
            'Production test checkout verification is unavailable or misconfigured.'
          );
        }
        if (!isUserInProdTestAllowlist(userId, env)) {
          throw new AppError(
            403,
            'PROD_TEST_MODE_FORBIDDEN',
            'Production test-mode checkout is restricted to allowlisted accounts.'
          );
        }
      } else if (env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
        throw new AppError(
          503,
          'PAYMENTS_UNAVAILABLE',
          'Razorpay Test Mode keys cannot verify production checkout.'
        );
      }
    }

    if (!env.RAZORPAY_KEY_SECRET) {
      throw new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Razorpay payment verification is disabled.');
    }
    const expectedSig = computeHmacHex(
      `${razorpayOrderId}|${razorpayPaymentId}`,
      env.RAZORPAY_KEY_SECRET
    );
    if (!safeTimingEqual(expectedSig, razorpaySignature)) {
      throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Razorpay signature verification failed.');
    }

    const { payment, subscription, credits } = await fulfillCapturedPayment({
      razorpayOrderId,
      razorpayPaymentId,
      userIdFilter: userId,
      clientVerified: true,
    });

    return {
      payment: formatPaymentDto(payment),
      subscription: {
        id: subscription._id.toString(),
        planCode: subscription.planCode,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        paymentMode: subscription.paymentMode || null,
        manualRenewalOnly: true,
      },
      credits: {
        planCode: credits.planCode,
        availableCredits: credits.availableCredits,
        monthlyAllowance: credits.monthlyAllowance,
        usedCreditsThisPeriod: credits.usedCreditsThisPeriod,
        periodStart: credits.periodStart,
        periodEnd: credits.periodEnd,
      },
    };
  }

  async function processWebhookEventRecord(eventDoc) {
    const payload = eventDoc.payloadSnapshot || {};
    const eventType = eventDoc.eventType;

    try {
      const paymentEntity = payload?.payload?.payment?.entity;
      const orderEntity = payload?.payload?.order?.entity;
      const orderId = eventDoc.razorpayOrderId || paymentEntity?.order_id || orderEntity?.id;
      const rzpPaymentId = eventDoc.razorpayPaymentId || paymentEntity?.id;

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (orderId) {
          await fulfillCapturedPayment({
            razorpayOrderId: orderId,
            razorpayPaymentId: rzpPaymentId,
            webhookVerified: true,
            expectedAmountPaise: paymentEntity?.amount ?? orderEntity?.amount ?? null,
            expectedCurrency: paymentEntity?.currency ?? orderEntity?.currency ?? null,
          });
        }
      } else if (eventType === 'payment.failed' && orderId) {
        const failedFilter = { razorpayOrderId: orderId, creditsGranted: 0 };
        if (env.APP_ENV === 'production') {
          if (env.RAZORPAY_PROD_TEST_MODE_ENABLED) {
            if (!isProdTestModeActive(env)) {
              throw new AppError(
                503,
                'PAYMENTS_UNAVAILABLE',
                'Production test-mode configuration is invalid or disabled.'
              );
            }
            const stored = await Payment.findOne({ razorpayOrderId: orderId }).lean();
            if (!stored) {
              throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found.');
            }
            if (stored.environmentMode !== 'test' || !stored.isProductionTestTransaction) {
              throw new AppError(
                403,
                'PAYMENT_MODE_MISMATCH',
                'Only stored production test-mode orders may be updated while production test mode is enabled.'
              );
            }
            if (!isUserInProdTestAllowlist(stored.userId, env)) {
              throw new AppError(
                403,
                'PROD_TEST_MODE_FORBIDDEN',
                'Account is not allowlisted for production test-mode payments.'
              );
            }
            failedFilter.environmentMode = 'test';
            failedFilter.isProductionTestTransaction = true;
          } else {
            failedFilter.environmentMode = 'live';
            failedFilter.isProductionTestTransaction = false;
          }
        }
        await Payment.updateOne(
          failedFilter,
          {
            $set: {
              status: 'failed',
              webhookVerified: true,
              razorpayPaymentId: rzpPaymentId || undefined,
              failureReason:
                paymentEntity?.error_description?.slice(0, 500) || 'Payment failed at gateway.',
            },
          }
        );
      }

      await WebhookEvent.updateOne(
        { _id: eventDoc._id },
        {
          $set: {
            processingStatus: 'processed',
            processedAt: new Date(),
            leaseOwner: null,
            leaseExpiresAt: null,
            errorMessage: null,
          },
        }
      );
      return { processed: true };
    } catch (err) {
      const nonRetryableCodes = new Set([
        'PAYMENT_MODE_MISMATCH',
        'PROD_TEST_MODE_FORBIDDEN',
        'PAYMENT_AMOUNT_MISMATCH',
        'ACTIVE_TEST_SUBSCRIPTION',
      ]);
      const terminalFailure =
        nonRetryableCodes.has(err?.code) ||
        (eventDoc.attemptCount || 0) >= 10 ||
        (err?.code === 'PAYMENT_ORDER_NOT_FOUND' && (eventDoc.attemptCount || 0) >= 3);
      await WebhookEvent.updateOne(
        { _id: eventDoc._id },
        {
          $set: {
            processingStatus: terminalFailure ? 'failed_terminal' : 'failed_retryable',
            errorMessage: (err?.message || 'Webhook processing error').slice(0, 500),
            leaseOwner: null,
            leaseExpiresAt: null,
            nextAttemptAt: new Date(Date.now() + 5000),
          },
        }
      );
      return { processed: false, error: err };
    }
  }

  /**
   * Durable Webhook Ingestion:
   * 1. Requires x-razorpay-event-id header.
   * 2. Verifies raw Buffer HMAC via crypto.timingSafeEqual().
   * 3. Atomically deduplicates & persists WebhookEvent (`processingStatus: 'received'`)
   *    BEFORE acknowledging 200 OK.
   * 4. Executes idempotent processing (with recoveryWorker fallback if interrupted).
   */
  async function ingestWebhook({ eventId, rawBodyBuffer, signature }) {
    if (
      env.APP_ENV === 'production' &&
      !env.RAZORPAY_PROD_TEST_MODE_ENABLED &&
      env.RAZORPAY_KEY_ID.startsWith('rzp_test_')
    ) {
      throw new AppError(
        503,
        'PAYMENTS_UNAVAILABLE',
        'Razorpay Test Mode webhooks are disabled when production test mode is inactive.'
      );
    }
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      throw new AppError(503, 'PAYMENTS_UNAVAILABLE', 'Razorpay webhooks are disabled in this environment.');
    }
    if (!eventId || typeof eventId !== 'string' || !eventId.trim()) {
      throw new AppError(400, 'MISSING_EVENT_ID', 'Missing x-razorpay-event-id header.');
    }
    if (!Buffer.isBuffer(rawBodyBuffer) || rawBodyBuffer.byteLength === 0) {
      throw new AppError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Empty or non-raw webhook body.');
    }

    const cleanEventId = eventId.trim();
    const expectedSig = computeHmacHex(rawBodyBuffer, env.RAZORPAY_WEBHOOK_SECRET);
    if (!signature || !safeTimingEqual(expectedSig, signature)) {
      throw new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature.');
    }

    let parsedPayload;
    try {
      parsedPayload = JSON.parse(rawBodyBuffer.toString('utf8'));
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Malformed webhook JSON payload.');
    }

    const paymentEntity = parsedPayload?.payload?.payment?.entity;
    const orderEntity = parsedPayload?.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id || null;
    const rzpPaymentId = paymentEntity?.id || null;
    const eventType = parsedPayload?.event || 'unknown';
    const webhookMode = isProdTestModeActive(env)
      ? 'test'
      : env.RAZORPAY_KEY_ID.startsWith('rzp_live_')
        ? 'live'
        : 'test';
    const httpLeaseOwner = `webhook-http-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;

    // Persist durable receipt BEFORE processing/acknowledging 200
    let eventDoc;
    try {
      eventDoc = await WebhookEvent.create({
        provider: 'razorpay',
        eventId: cleanEventId,
        eventType,
        razorpayOrderId: orderId,
        razorpayPaymentId: rzpPaymentId,
        rawBodyHash: sha256Hex(rawBodyBuffer),
        payloadSnapshot: parsedPayload,
        signatureVerified: true,
        environmentMode: webhookMode,
        processingStatus: 'received',
        attemptCount: 1,
      });
    } catch (err) {
      if (err?.code === 11000) {
        const now = new Date();
        const reclaimed = await WebhookEvent.findOneAndUpdate(
          {
            provider: 'razorpay',
            eventId: cleanEventId,
            processingStatus: { $in: ['received', 'failed_retryable', 'processing'] },
            $or: [{ leaseExpiresAt: null }, { leaseExpiresAt: { $lte: now } }],
          },
          {
            $set: {
              processingStatus: 'processing',
              leaseOwner: httpLeaseOwner,
              leaseExpiresAt: new Date(now.getTime() + env.OPERATION_LEASE_TTL_MS),
            },
            $inc: { attemptCount: 1 },
          },
          { returnDocument: 'after' }
        );
        if (reclaimed) {
          await processWebhookEventRecord(reclaimed);
        }
        return { received: true, deduplicated: true };
      }
      throw err;
    }

    // Attempt immediate processing under worker lease (reconciled cleanly if interrupted)
    await WebhookEvent.updateOne(
      { _id: eventDoc._id },
      {
        $set: {
          processingStatus: 'processing',
          leaseOwner: httpLeaseOwner,
          leaseExpiresAt: new Date(Date.now() + env.OPERATION_LEASE_TTL_MS),
        },
      }
    );

    await processWebhookEventRecord(eventDoc);
    return { received: true, deduplicated: false };
  }

  async function getPaymentHistory(userId, { page = 1, limit = 10, mode } = {}) {
    const filter = { userId };
    if (env.APP_ENV === 'production') {
      const normalizedUserId = userId.toString().trim().toLowerCase();
      const inConfiguredAllowlist = Array.isArray(env.razorpayProdTestAllowlistUserIds)
        ? env.razorpayProdTestAllowlistUserIds.includes(normalizedUserId)
        : false;
      if (isProdTestModeActive(env) && isUserInProdTestAllowlist(userId, env)) {
        if (mode === 'live') {
          filter.environmentMode = 'live';
          filter.isProductionTestTransaction = false;
        } else {
          filter.environmentMode = 'test';
          filter.isProductionTestTransaction = true;
        }
      } else if (mode === 'test' && inConfiguredAllowlist) {
        filter.environmentMode = 'test';
        filter.isProductionTestTransaction = true;
      } else {
        // Production live history must NEVER mix in test transactions.
        filter.environmentMode = 'live';
        filter.isProductionTestTransaction = false;
      }
    } else if (mode === 'test' || mode === 'live') {
      filter.environmentMode = mode;
    }

    const skip = (page - 1) * limit;
    const [payments, totalItems] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Payment.countDocuments(filter),
    ]);

    return {
      payments: payments.map(formatPaymentDto),
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  return {
    getPlansPublicCatalog,
    getCurrentSubscription,
    createProOrder,
    fulfillCapturedPayment,
    verifyClientCheckout,
    processWebhookEventRecord,
    ingestWebhook,
    getPaymentHistory,
  };
}

function formatPaymentDto(p) {
  return {
    id: p._id.toString(),
    planCode: p.planCode,
    amountPaise: p.amountPaise,
    currency: p.currency,
    status: p.status,
    environmentMode: p.environmentMode,
    isProductionTestTransaction: Boolean(p.isProductionTestTransaction),
    isTestMode: p.environmentMode === 'test',
    razorpayOrderId: p.razorpayOrderId,
    razorpayPaymentId: p.razorpayPaymentId || null,
    receiptNumber: p.receiptNumber,
    periodStart: p.periodStart,
    periodEnd: p.periodEnd,
    createdAt: p.createdAt,
  };
}
