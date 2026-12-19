import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Subscription } from '../models/Subscription.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { CreditTransaction } from '../models/CreditTransaction.js';
import { AppError } from '../utils/errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Runs inside an active MongoDB transaction session to provision a first-time user:
 * User -> active Free Subscription -> User.activeSubscriptionId -> UsageCredit -> immutable signup_grant ledger.
 */
export async function provisionNewUserInTx(
  { googleId, email, emailVerified, displayName, avatarUrl },
  session,
  env
) {
  const now = new Date();
  const freeCredits = env.FREE_PLAN_MONTHLY_CREDITS;

  const [user] = await User.create(
    [
      {
        googleId,
        email,
        emailVerified,
        displayName,
        avatarUrl: avatarUrl || null,
        role: 'user',
        accountStatus: 'active',
        preferences: { theme: 'dark', editorBackdrop: 'checkerboard' },
        lastLoginAt: now,
      },
    ],
    { session }
  );

  const [subscription] = await Subscription.create(
    [
      {
        userId: user._id,
        planCode: 'free',
        status: 'active',
        currentPeriodStart: now,
        currentPeriodEnd: null,
        lastPaymentId: null,
      },
    ],
    { session }
  );

  user.activeSubscriptionId = subscription._id;
  await user.save({ session });

  const [usageCredit] = await UsageCredit.create(
    [
      {
        userId: user._id,
        planCode: 'free',
        availableCredits: freeCredits,
        monthlyAllowance: freeCredits,
        usedCreditsThisPeriod: 0,
        lifetimeCreditsUsed: 0,
        totalUploadsCount: 0,
        totalEditsCount: 0,
        totalBgRemovalsCount: 0,
        periodStart: now,
        periodEnd: addDays(now, 30),
      },
    ],
    { session }
  );

  if (freeCredits > 0) {
    await CreditTransaction.create(
      [
        {
          userId: user._id,
          type: 'signup_grant',
          operation: 'plan_allocation',
          amount: freeCredits,
          balanceAfter: freeCredits,
          idempotencyKey: `signup:${user._id.toString()}`,
          description: `Initial Free plan signup credit allowance (${freeCredits} credits)`,
          createdAt: now,
        },
      ],
      { session }
    );
  }

  return { user, subscription, usageCredit };
}

/**
 * Unified Pro expiry & Free monthly rollover synchronization helper.
 * Runs BEFORE reading credit/subscription balances and BEFORE every credit debit.
 *
 * Exact 6-step Expired-Pro-to-Free transaction:
 * 1. Identify expired active Pro subscription (`currentPeriodEnd <= now`).
 * 2. Expire active Pro subscription FIRST (preserving partial active unique index on `userId`).
 * 3. Create new active Free subscription.
 * 4. Update User.activeSubscriptionId to the new Free subscription.
 * 5. Reset UsageCredit to configured Free allowance.
 * 6. Append immutable `plan_downgrade_expiry` CreditTransaction audit entry.
 */
export async function syncSubscriptionAndCredits(userId, env, existingSession = null) {
  const execute = async (session) => {
    const now = new Date();
    const freeCredits = env.FREE_PLAN_MONTHLY_CREDITS;

    const activeSub = await Subscription.findOne({ userId, status: 'active' }).session(session);
    const usageCredit = await UsageCredit.findOne({ userId }).session(session);

    if (!usageCredit) {
      throw new AppError(404, 'CREDIT_WALLET_NOT_FOUND', 'Credit wallet not found.');
    }

    // Exact 6-step Expired-Pro-to-Free transition
    if (
      activeSub &&
      activeSub.planCode === 'pro' &&
      activeSub.currentPeriodEnd &&
      activeSub.currentPeriodEnd.getTime() <= now.getTime()
    ) {
      const expiredProId = activeSub._id;

      // Step 2: Expire existing active Pro FIRST
      activeSub.status = 'expired';
      await activeSub.save({ session });

      // Step 3: Create new active Free subscription
      const [newFreeSub] = await Subscription.create(
        [
          {
            userId,
            planCode: 'free',
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: null,
            lastPaymentId: null,
          },
        ],
        { session }
      );

      // Step 4: Link User.activeSubscriptionId
      await User.updateOne(
        { _id: userId },
        { $set: { activeSubscriptionId: newFreeSub._id } },
        { session }
      );

      // Step 5: Reset UsageCredit to Free allowance
      const nextPeriodEnd = addDays(now, 30);
      usageCredit.planCode = 'free';
      usageCredit.availableCredits = freeCredits;
      usageCredit.monthlyAllowance = freeCredits;
      usageCredit.usedCreditsThisPeriod = 0;
      usageCredit.periodStart = now;
      usageCredit.periodEnd = nextPeriodEnd;
      await usageCredit.save({ session });

      // Step 6: Immutable audit ledger entry
      if (freeCredits > 0) {
        await CreditTransaction.create(
          [
            {
              userId,
              type: 'plan_downgrade_expiry',
              operation: 'plan_allocation',
              amount: freeCredits,
              balanceAfter: freeCredits,
              idempotencyKey: `expiry_downgrade:${expiredProId.toString()}`,
              description: `30-day Pro pass expired — returned to Free plan (${freeCredits} credits)`,
              createdAt: now,
            },
          ],
          { session }
        );
      }

      return { subscription: newFreeSub, credits: usageCredit };
    }

    // Active Free monthly reset rollover
    if (
      activeSub &&
      activeSub.planCode === 'free' &&
      usageCredit.periodEnd &&
      usageCredit.periodEnd.getTime() <= now.getTime()
    ) {
      const nextPeriodEnd = addDays(now, 30);
      const cycleKey = `monthly_reset:${userId.toString()}:${usageCredit.periodEnd.toISOString()}`;

      usageCredit.availableCredits = freeCredits;
      usageCredit.monthlyAllowance = freeCredits;
      usageCredit.usedCreditsThisPeriod = 0;
      usageCredit.periodStart = now;
      usageCredit.periodEnd = nextPeriodEnd;
      await usageCredit.save({ session });

      if (freeCredits > 0) {
        await CreditTransaction.create(
          [
            {
              userId,
              type: 'monthly_reset',
              operation: 'plan_allocation',
              amount: freeCredits,
              balanceAfter: freeCredits,
              idempotencyKey: cycleKey,
              description: `Monthly Free credit allowance reset (${freeCredits} credits)`,
              createdAt: now,
            },
          ],
          { session }
        );
      }

      return { subscription: activeSub, credits: usageCredit };
    }

    return { subscription: activeSub, credits: usageCredit };
  };

  if (existingSession) {
    return execute(existingSession);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await execute(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Atomic $gte-guarded debit inside MongoDB session + immutable debit ledger insert.
 */
export async function deductCreditsForOperation(
  { userId, cost, operation = 'background_removal', operationDocId, imageId = null, description },
  session
) {
  const dedKey = `deduct:${operationDocId.toString()}`;
  const existingDebit = await CreditTransaction.findOne({ idempotencyKey: dedKey }).session(session);
  if (existingDebit) {
    const wallet = await UsageCredit.findOne({ userId }).session(session);
    return { usageCredit: wallet, transaction: existingDebit, deduplicated: true };
  }

  const updatedWallet = await UsageCredit.findOneAndUpdate(
    { userId, availableCredits: { $gte: cost } },
    {
      $inc: {
        availableCredits: -cost,
        usedCreditsThisPeriod: cost,
        lifetimeCreditsUsed: cost,
      },
    },
    { returnDocument: 'after', session }
  );

  if (!updatedWallet) {
    throw new AppError(
      402,
      'INSUFFICIENT_CREDITS',
      'Insufficient editing credits. Upgrade to Pro or wait for your next monthly reset.'
    );
  }

  const [transaction] = await CreditTransaction.create(
    [
      {
        userId,
        imageId,
        operationId: operationDocId,
        type: 'debit',
        operation,
        amount: -cost,
        balanceAfter: updatedWallet.availableCredits,
        idempotencyKey: dedKey,
        description: description.slice(0, 255),
        createdAt: new Date(),
      },
    ],
    { session }
  );

  return { usageCredit: updatedWallet, transaction, deduplicated: false };
}

/**
 * Idempotent credit restoration for failed/timed-out/rate-limited/oversized AI operations.
 * Appends a new CreditTransaction entry with `idempotencyKey: refund:<operationDocId>`
 * and never mutates existing ledger entries.
 */
export async function refundCreditsOnFailure(
  { userId, cost, operationDocId, imageId = null, reason },
  externalSession = null
) {
  const execute = async (session) => {
    const refundKey = `refund:${operationDocId.toString()}`;
    const existingRefund = await CreditTransaction.findOne({ idempotencyKey: refundKey }).session(
      session
    );
    if (existingRefund) {
      const wallet = await UsageCredit.findOne({ userId }).session(session);
      return { usageCredit: wallet, transaction: existingRefund, alreadyRefunded: true };
    }

    const dedKey = `deduct:${operationDocId.toString()}`;
    const existingDebit = await CreditTransaction.findOne({ idempotencyKey: dedKey }).session(
      session
    );
    if (!existingDebit) {
      const wallet = await UsageCredit.findOne({ userId }).session(session);
      return { usageCredit: wallet, transaction: null, noDebitFound: true };
    }

    const wallet = await UsageCredit.findOneAndUpdate(
      { userId },
      {
        $inc: {
          availableCredits: cost,
          usedCreditsThisPeriod: -cost,
          lifetimeCreditsUsed: -cost,
        },
      },
      { returnDocument: 'after', session }
    );

    if (wallet && (wallet.usedCreditsThisPeriod < 0 || wallet.lifetimeCreditsUsed < 0)) {
      wallet.usedCreditsThisPeriod = Math.max(0, wallet.usedCreditsThisPeriod);
      wallet.lifetimeCreditsUsed = Math.max(0, wallet.lifetimeCreditsUsed);
      await wallet.save({ session });
    }

    const [refundTx] = await CreditTransaction.create(
      [
        {
          userId,
          imageId,
          operationId: operationDocId,
          type: 'refund_on_failure',
          operation: 'background_removal',
          amount: cost,
          balanceAfter: wallet.availableCredits,
          idempotencyKey: refundKey,
          description: (reason || 'Automatic credit refund after AI processing failure').slice(0, 255),
          createdAt: new Date(),
        },
      ],
      { session }
    );

    return { usageCredit: wallet, transaction: refundTx, alreadyRefunded: false };
  };

  if (externalSession) {
    return execute(externalSession);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await execute(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function getCreditTransactions(userId, { page = 1, limit = 20, type = 'all' } = {}) {
  const filter = { userId };
  if (type && type !== 'all') {
    filter.type = type;
  }
  const skip = (page - 1) * limit;
  const [transactions, totalItems] = await Promise.all([
    CreditTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    CreditTransaction.countDocuments(filter),
  ]);

  return {
    transactions: transactions.map((tx) => ({
      id: tx._id.toString(),
      type: tx.type,
      operation: tx.operation,
      amount: tx.amount,
      balanceAfter: tx.balanceAfter,
      description: tx.description,
      imageId: tx.imageId ? tx.imageId.toString() : null,
      paymentId: tx.paymentId ? tx.paymentId.toString() : null,
      createdAt: tx.createdAt,
    })),
    meta: {
      page,
      limit,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / limit)),
    },
  };
}
