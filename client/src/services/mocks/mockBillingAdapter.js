import { envConfig } from '../../config/env.js';
import {
  getMockStore,
  makeMockError,
  makeMockResponse,
  syncMockSubscriptionAndCredits,
} from './mockStore.js';
import { requireMockAuth } from './mockAuthAdapter.js';

const PRO_PRICE_PAISE = 19900;
const DAY_MS = 24 * 3600_000;

export function handleMockBillingRoute(method, path, query, config, body) {
  if (method === 'GET' && path === '/subscriptions/plans') {
    // Pro checkout is simulated in Dev/Phase-2 mock mode only; pricing remains explicitly unconfirmed commercially.
    const checkoutEnabled = !envConfig.isProd;
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        checkoutEnabled,
        plans: [
          {
            code: 'free',
            name: 'Free Plan',
            tagline: 'Starter',
            pricePaise: 0,
            currency: 'INR',
            billingType: 'monthly_free',
            monthlyCredits: 5,
            features: [
              '5 monthly AI background removal credits',
              `Max ${envConfig.maxUploadSizeMb} MB & ${envConfig.maxUploadMegapixels} MP image uploads`,
              'Unlimited Resize, Compress, Filters & Format Converter',
              'Personal My Images cloud history',
            ],
          },
          {
            code: 'pro',
            name: 'Pro Plan',
            tagline: 'Studio Tier · 30-Day Pass',
            pricePaise: PRO_PRICE_PAISE,
            currency: 'INR',
            isPriceConfirmed: false,
            priceLabel: '₹199 (Test Placeholder)',
            durationDays: 30,
            manualRenewalOnly: true,
            monthlyCredits: 100,
            features: [
              '100 AI background removal credits per 30-day pass',
              `Full-resolution uploads up to ${envConfig.maxUploadSizeMb} MB / ${envConfig.maxUploadMegapixels} MP`,
              'Full access to all 5 Cloudinary & ClearBackdrop tools',
              'Manual 30-day renewal — zero auto-recurring charges',
            ],
          },
        ],
      },
    });
  }

  if (method === 'GET' && path === '/subscriptions/current') {
    const state = requireMockAuth(config);
    syncMockSubscriptionAndCredits();
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        subscription: { ...state.subscription },
      },
    });
  }

  if (method === 'POST' && path === '/payments/orders') {
    const state = requireMockAuth(config);
    syncMockSubscriptionAndCredits();

    if (body?.planCode !== 'pro') {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Only the Pro 30-day pass can be purchased.');
    }
    if (
      state.subscription.planCode === 'pro' &&
      state.subscription.status === 'active' &&
      state.subscription.currentPeriodEnd &&
      new Date(state.subscription.currentPeriodEnd).getTime() > Date.now()
    ) {
      throw makeMockError(
        config,
        409,
        'ALREADY_SUBSCRIBED',
        'You already have an active 30-day Pro period.'
      );
    }

    const orderId = `order_RzpTest_${Date.now().toString(36)}`;
    const paymentId = `pay_int_${Date.now().toString(36)}`;

    state.pendingOrders[orderId] = {
      id: paymentId,
      orderId,
      planCode: 'pro',
      amountPaise: PRO_PRICE_PAISE,
      currency: 'INR',
      status: 'created',
      createdAt: new Date().toISOString(),
    };

    return makeMockResponse(config, 201, {
      success: true,
      data: {
        paymentId,
        orderId,
        amountPaise: PRO_PRICE_PAISE,
        currency: 'INR',
        razorpayKeyId: envConfig.razorpayKeyId || 'rzp_test_pixlume_mock',
        prefill: {
          name: state.user.displayName,
          email: state.user.email,
        },
      },
    });
  }

  if (method === 'POST' && path === '/payments/verify') {
    const state = requireMockAuth(config);
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body || {};
    const pending = state.pendingOrders[razorpayOrderId];

    if (!pending) {
      throw makeMockError(config, 404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found.');
    }
    if (!razorpaySignature || razorpaySignature === 'invalid') {
      throw makeMockError(config, 400, 'INVALID_PAYMENT_SIGNATURE', 'Razorpay payment signature verification failed.');
    }

    // Idempotent 7-step Pro upgrade simulation
    if (pending.status !== 'captured') {
      const now = Date.now();
      const startIso = new Date(now).toISOString();
      const endIso = new Date(now + 30 * DAY_MS).toISOString();
      const newSubId = `sub_pro_${now}`;

      pending.status = 'captured';
      pending.razorpayPaymentId = razorpayPaymentId || `pay_rzp_${now.toString(36)}`;
      pending.subscriptionId = newSubId;
      pending.receiptNumber = `PIX-${now.toString().slice(-6)}`;

      state.subscription = {
        id: newSubId,
        planCode: 'pro',
        status: 'active',
        currentPeriodStart: startIso,
        currentPeriodEnd: endIso,
        manualRenewalOnly: true,
      };
      state.user.activeSubscriptionId = newSubId;

      state.credits.planCode = 'pro';
      state.credits.availableCredits = 100;
      state.credits.monthlyAllowance = 100;
      state.credits.usedCreditsThisPeriod = 0;
      state.credits.periodStart = startIso;
      state.credits.periodEnd = endIso;

      state.payments.unshift({
        id: pending.id,
        planCode: 'pro',
        amountPaise: pending.amountPaise,
        currency: 'INR',
        status: 'captured',
        environmentMode: 'test',
        razorpayOrderId,
        razorpayPaymentId: pending.razorpayPaymentId,
        receiptNumber: pending.receiptNumber,
        periodStart: startIso,
        periodEnd: endIso,
        createdAt: startIso,
      });

      state.transactions.unshift({
        id: `tx_upgrade_${now}`,
        type: 'plan_upgrade',
        operation: 'pro_plan_purchase',
        amount: 100,
        balanceAfter: 100,
        description: 'Pro 30-Day Pass Activated (100 credits, Manual Renewal)',
        imageId: null,
        assetName: `order/${razorpayOrderId}`,
        createdAt: startIso,
      });
    }

    const paymentRecord =
      state.payments.find((p) => p.razorpayOrderId === razorpayOrderId) || state.payments[0];

    return makeMockResponse(config, 200, {
      success: true,
      message: 'Payment verified and Pro 30-day plan activated.',
      data: {
        payment: paymentRecord,
        subscription: { ...state.subscription },
        credits: { ...state.credits },
      },
    });
  }

  if (method === 'GET' && path === '/payments/history') {
    const state = requireMockAuth(config);
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.min(50, Math.max(1, Number(query.get('limit') || 10)));
    const totalItems = state.payments.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;

    return makeMockResponse(config, 200, {
      success: true,
      data: { payments: state.payments.slice(start, start + limit) },
      meta: { page, limit, totalItems, totalPages },
    });
  }

  if (method === 'GET' && path === '/credits/balance') {
    const state = requireMockAuth(config);
    syncMockSubscriptionAndCredits();
    return makeMockResponse(config, 200, {
      success: true,
      data: { ...state.credits },
    });
  }

  if (method === 'GET' && path === '/credits/transactions') {
    const state = requireMockAuth(config);
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.min(50, Math.max(1, Number(query.get('limit') || 20)));
    const type = query.get('type') || 'all';

    let txs = [...state.transactions];
    if (type !== 'all') {
      txs = txs.filter((tx) => tx.type === type);
    }

    const totalItems = txs.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;

    return makeMockResponse(config, 200, {
      success: true,
      data: { transactions: txs.slice(start, start + limit) },
      meta: { page, limit, totalItems, totalPages },
    });
  }

  return null;
}
