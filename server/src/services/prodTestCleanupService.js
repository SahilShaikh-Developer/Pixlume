import mongoose from 'mongoose';
import { CreditTransaction } from '../models/CreditTransaction.js';
import { Payment } from '../models/Payment.js';
import { Subscription } from '../models/Subscription.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { User } from '../models/User.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { addDays } from './creditService.js';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
export const CLEANUP_CONFIRM_TOKEN = 'REVERT_PROD_TEST_TO_FREE';

export function parseCleanupUserIds(rawInput) {
  const items = Array.isArray(rawInput)
    ? rawInput.flatMap((v) => String(v).split(','))
    : String(rawInput || '').split(',');

  const trimmed = items.map((s) => s.trim()).filter(Boolean);
  if (trimmed.length === 0) {
    throw new Error(
      'CLEANUP_INVALID_ARGS: Exactly one explicit MongoDB User ID must be supplied via --user-id or --user-ids.'
    );
  }
  if (trimmed.length > 1) {
    throw new Error(
      `CLEANUP_INVALID_ARGS: Multiple User IDs (${trimmed.length}) are not allowed. Specify exactly ONE MongoDB User ID per invocation to prevent partial cleanup.`
    );
  }

  const singleId = trimmed[0];
  if (!OBJECT_ID_REGEX.test(singleId)) {
    throw new Error(
      `CLEANUP_INVALID_ARGS: Invalid MongoDB ObjectId: ${singleId}. Wildcards and emails are rejected.`
    );
  }

  return singleId.toLowerCase();
}

function isPendingTestPayment(payment) {
  return (
    payment.status === 'created' ||
    payment.status === 'attempted' ||
    (payment.status === 'captured' && (payment.creditsGranted || 0) === 0)
  );
}

async function findPendingTestWebhooks(testOrderIds, session = null) {
  if (testOrderIds.length === 0) return [];
  const query = WebhookEvent.find({
    provider: 'razorpay',
    environmentMode: { $in: ['test', null] },
    processingStatus: { $in: ['received', 'processing', 'failed_retryable'] },
    $or: [
      { razorpayOrderId: { $in: testOrderIds } },
      { 'payloadSnapshot.payload.payment.entity.order_id': { $in: testOrderIds } },
      { 'payloadSnapshot.payload.order.entity.id': { $in: testOrderIds } },
    ],
  }).sort({ createdAt: 1 });
  if (session) query.session(session);
  return query.lean();
}

function formatPaymentSummary(p) {
  return {
    id: p._id.toString(),
    razorpayOrderId: p.razorpayOrderId,
    razorpayPaymentId: p.razorpayPaymentId || null,
    amountPaise: p.amountPaise,
    currency: p.currency,
    status: p.status,
    creditsGranted: p.creditsGranted,
    receiptNumber: p.receiptNumber,
    environmentMode: p.environmentMode,
    isProductionTestTransaction: Boolean(p.isProductionTestTransaction),
    createdAt: p.createdAt,
  };
}

function formatSubscriptionSummary(s) {
  return {
    id: s._id.toString(),
    planCode: s.planCode,
    status: s.status,
    paymentMode: s.paymentMode || null,
    lastPaymentId: s.lastPaymentId ? s.lastPaymentId.toString() : null,
    currentPeriodStart: s.currentPeriodStart,
    currentPeriodEnd: s.currentPeriodEnd,
  };
}

function formatWebhookSummary(w) {
  return {
    id: w._id.toString(),
    eventId: w.eventId,
    eventType: w.eventType,
    razorpayOrderId: w.razorpayOrderId || null,
    processingStatus: w.processingStatus,
    attemptCount: w.attemptCount,
    createdAt: w.createdAt,
  };
}

async function inspectUserWithinContext(userId, session = null) {
  const userQuery = User.findById(userId);
  if (session) userQuery.session(session);
  const user = await userQuery;

  if (!user) {
    return {
      userId,
      found: false,
      eligibleForCleanup: false,
      plannedAction: 'USER_NOT_FOUND',
      blockedReason: 'No User document exists for this ID.',
      activeTestSubscriptions: [],
      protectedActiveSubscriptions: [],
      testPayments: [],
      livePaymentsCount: 0,
      pendingTestPayments: [],
      pendingTestWebhooks: [],
      currentCreditBalance: null,
    };
  }

  const activeSubsQuery = Subscription.find({ userId: user._id, status: 'active' });
  if (session) activeSubsQuery.session(session);
  const activeSubs = await activeSubsQuery;

  const testPaymentsQuery = Payment.find({
    userId: user._id,
    environmentMode: 'test',
    isProductionTestTransaction: true,
  }).sort({ createdAt: -1 });
  if (session) testPaymentsQuery.session(session);
  const testPayments = await testPaymentsQuery.lean();

  const livePaymentsCountQuery = Payment.countDocuments({
    userId: user._id,
    environmentMode: 'live',
  });
  if (session) livePaymentsCountQuery.session(session);
  const livePaymentsCount = await livePaymentsCountQuery;

  const walletQuery = UsageCredit.findOne({ userId: user._id });
  if (session) walletQuery.session(session);
  const wallet = await walletQuery;

  const testPaymentById = new Map(testPayments.map((p) => [p._id.toString(), p]));
  const testOrderIds = testPayments.map((p) => p.razorpayOrderId).filter(Boolean);

  const pendingTestPayments = testPayments.filter(isPendingTestPayment);
  const pendingTestWebhooks = await findPendingTestWebhooks(testOrderIds, session);

  const activeTestSubscriptions = [];
  const protectedActiveSubscriptions = [];

  for (const sub of activeSubs) {
    const linkedTestPayment = sub.lastPaymentId
      ? testPaymentById.get(sub.lastPaymentId.toString())
      : null;
    if (sub.planCode === 'pro' && sub.paymentMode === 'test' && linkedTestPayment) {
      activeTestSubscriptions.push(sub);
    } else if (sub.planCode === 'pro') {
      protectedActiveSubscriptions.push(sub);
    }
  }

  let eligibleForCleanup = false;
  let plannedAction = 'NOOP_ALREADY_CLEAN';
  let blockedReason = null;

  if (protectedActiveSubscriptions.length > 0) {
    plannedAction = 'PROTECTED_NON_TEST_SUBSCRIPTION';
    blockedReason =
      'Active Pro subscription is not verified as a production Razorpay Test Mode subscription. Refusing to modify.';
  } else if (pendingTestPayments.length > 0 || pendingTestWebhooks.length > 0) {
    plannedAction = 'BLOCKED_PENDING_EVENTS';
    blockedReason =
      'Pending production test payment(s) or webhook event(s) could still grant credits. Reconcile or resolve them before cleanup.';
  } else if (activeTestSubscriptions.length === 1) {
    eligibleForCleanup = true;
    plannedAction = 'EXPIRE_TEST_PRO_AND_RESTORE_FREE';
  } else if (activeTestSubscriptions.length > 1) {
    plannedAction = 'BLOCKED_MULTIPLE_ACTIVE_SUBS';
    blockedReason = 'Unexpected multiple active test Pro subscriptions found.';
  }

  return {
    userId: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    found: true,
    eligibleForCleanup,
    plannedAction,
    blockedReason,
    activeTestSubscriptions: activeTestSubscriptions.map(formatSubscriptionSummary),
    protectedActiveSubscriptions: protectedActiveSubscriptions.map(formatSubscriptionSummary),
    testPayments: testPayments.map(formatPaymentSummary),
    livePaymentsCount,
    pendingTestPayments: pendingTestPayments.map(formatPaymentSummary),
    pendingTestWebhooks: pendingTestWebhooks.map(formatWebhookSummary),
    currentCreditBalance: wallet
      ? {
          planCode: wallet.planCode,
          availableCredits: wallet.availableCredits,
          monthlyAllowance: wallet.monthlyAllowance,
          usedCreditsThisPeriod: wallet.usedCreditsThisPeriod,
          periodStart: wallet.periodStart,
          periodEnd: wallet.periodEnd,
        }
      : null,
    _docs: {
      user,
      activeTestSubscriptions,
      wallet,
    },
  };
}

function stripInternalDocs(report) {
  const { _docs, ...publicReport } = report;
  return publicReport;
}

export async function inspectUserProdTestCleanup(userId) {
  const report = await inspectUserWithinContext(userId, null);
  return stripInternalDocs(report);
}

/**
 * Atomically reverts ONE explicitly supplied user's verified production test Pro subscription
 * back to an active Free subscription and restores the configured Free credit allowance.
 * Never deletes Payment, WebhookEvent, CreditTransaction, or Subscription history.
 */
export async function cleanupUserProdTest(userId, { freeCredits = 5 } = {}) {
  if (!Number.isInteger(freeCredits) || freeCredits < 0) {
    throw new Error('CLEANUP_INVALID_CONFIG: freeCredits must be a non-negative integer.');
  }

  const session = await mongoose.startSession();
  let outcome;

  try {
    await session.withTransaction(async () => {
      const inspection = await inspectUserWithinContext(userId, session);

      if (!inspection.found) {
        outcome = {
          ...stripInternalDocs(inspection),
          applied: false,
          result: 'user_not_found',
        };
        return;
      }

      if (inspection.plannedAction === 'NOOP_ALREADY_CLEAN') {
        outcome = {
          ...stripInternalDocs(inspection),
          applied: false,
          result: 'already_clean',
        };
        return;
      }

      if (!inspection.eligibleForCleanup) {
        outcome = {
          ...stripInternalDocs(inspection),
          applied: false,
          result: 'blocked',
        };
        return;
      }

      const { user, activeTestSubscriptions, wallet } = inspection._docs;
      if (!wallet) {
        throw new Error(`CLEANUP_DATA_ERROR: UsageCredit wallet missing for user ${user._id.toString()}.`);
      }

      const now = new Date();
      const testProSub = activeTestSubscriptions[0];
      const previousCredits = wallet.availableCredits;

      // 1. Expire the test-created Pro subscription FIRST (preserves active partial unique index)
      testProSub.status = 'expired';
      testProSub.currentPeriodEnd = now;
      await testProSub.save({ session });

      // 2. Create a new active Free subscription (preserving the expired test Pro record for audit)
      const [newFreeSub] = await Subscription.create(
        [
          {
            userId: user._id,
            planCode: 'free',
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: null,
            lastPaymentId: null,
            paymentMode: null,
          },
        ],
        { session }
      );

      // 3. Update User.activeSubscriptionId
      await User.updateOne(
        { _id: user._id },
        { $set: { activeSubscriptionId: newFreeSub._id } },
        { session }
      );

      // 4. Restore configured Free credit allowance
      const nextPeriodEnd = addDays(now, 30);
      wallet.planCode = 'free';
      wallet.availableCredits = freeCredits;
      wallet.monthlyAllowance = freeCredits;
      wallet.usedCreditsThisPeriod = 0;
      wallet.periodStart = now;
      wallet.periodEnd = nextPeriodEnd;
      await wallet.save({ session });

      // 5. Append immutable auditable CreditTransaction entry ONLY when credit balance actually changes.
      // Preserves the CreditTransaction non-zero amount constraint and avoids false credit grants on zero delta.
      const delta = freeCredits - previousCredits;
      let ledgerEntry = null;
      let ledgerNote = null;

      if (delta !== 0) {
        [ledgerEntry] = await CreditTransaction.create(
          [
            {
              userId: user._id,
              paymentId: testProSub.lastPaymentId,
              type: 'plan_downgrade_expiry',
              operation: 'system',
              amount: delta,
              balanceAfter: freeCredits,
              idempotencyKey: `prod_test_cleanup:${testProSub._id.toString()}`,
              isTestMode: true,
              description: `[TEST MODE CLEANUP] Reverted prod test Pro to Free (${previousCredits} -> ${freeCredits} credits)`,
              createdAt: now,
            },
          ],
          { session }
        );
      } else {
        ledgerNote =
          'No credit movement occurred (balance already matched Free allowance); CreditTransaction omitted while Subscription audit history was preserved.';
      }

      outcome = {
        ...stripInternalDocs(inspection),
        applied: true,
        result: 'cleaned',
        expiredTestSubscriptionId: testProSub._id.toString(),
        newFreeSubscriptionId: newFreeSub._id.toString(),
        restoredCreditBalance: {
          planCode: wallet.planCode,
          previousCredits,
          availableCredits: wallet.availableCredits,
          monthlyAllowance: wallet.monthlyAllowance,
          periodEnd: wallet.periodEnd,
        },
        creditDelta: delta,
        creditTransactionCreated: Boolean(ledgerEntry),
        ledgerTransactionId: ledgerEntry ? ledgerEntry._id.toString() : null,
        ledgerNote,
      };
    });
  } finally {
    await session.endSession();
  }

  return outcome;
}

export async function runProdTestCleanup({
  userId,
  userIds,
  apply = false,
  confirmToken = '',
  freeCredits = 5,
  appEnv = 'production',
  prodTestModeEnabled = false,
} = {}) {
  if (userId !== undefined && userIds !== undefined) {
    throw new Error('CLEANUP_INVALID_ARGS: Supply either userId or userIds (single ID), not both.');
  }
  const singleUserId = parseCleanupUserIds(userId !== undefined ? userId : userIds);

  if (appEnv !== 'production') {
    throw new Error(
      `CLEANUP_ENV_GUARD: Expected APP_ENV=production, received APP_ENV=${appEnv || '(unset)'}.`
    );
  }

  if (apply) {
    if (confirmToken !== CLEANUP_CONFIRM_TOKEN) {
      throw new Error(
        `CLEANUP_CONFIRMATION_REQUIRED: Pass --confirm=${CLEANUP_CONFIRM_TOKEN} alongside --apply to execute writes.`
      );
    }
    if (prodTestModeEnabled) {
      throw new Error(
        'CLEANUP_FLAG_ACTIVE: RAZORPAY_PROD_TEST_MODE_ENABLED is still true. Disable it in the environment first before running --apply.'
      );
    }
  }

  const singleResult = apply
    ? await cleanupUserProdTest(singleUserId, { freeCredits })
    : { ...(await inspectUserProdTestCleanup(singleUserId)), applied: false, result: 'dry_run' };
  const results = [singleResult];

  const hasBlockedOrMissing = results.some(
    (r) =>
      r.plannedAction === 'PROTECTED_NON_TEST_SUBSCRIPTION' ||
      r.plannedAction === 'BLOCKED_PENDING_EVENTS' ||
      r.plannedAction === 'BLOCKED_MULTIPLE_ACTIVE_SUBS' ||
      r.plannedAction === 'USER_NOT_FOUND'
  );

  return {
    mode: apply ? 'apply' : 'dry_run',
    freeCredits,
    warnings: prodTestModeEnabled
      ? ['RAZORPAY_PROD_TEST_MODE_ENABLED is still true; set it to false before running --apply.']
      : [],
    hasBlockedOrMissing,
    users: results,
  };
}
