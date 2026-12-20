/**
 * One-time backend CLI maintenance script to revert EXACTLY ONE explicitly supplied
 * account from a production Razorpay Test Mode Pro subscription back to the Free plan.
 *
 * NO public HTTP endpoint exposes this logic.
 * Multiple User IDs per invocation are rejected before connecting to MongoDB.
 *
 * Usage (dry-run — default, zero database writes):
 *   node src/scripts/cleanupProdTestMode.js --user-id <mongoUserId>
 *
 * Usage (apply — requires RAZORPAY_PROD_TEST_MODE_ENABLED=false and explicit confirmation):
 *   node src/scripts/cleanupProdTestMode.js --user-id <mongoUserId> --apply --confirm=REVERT_PROD_TEST_TO_FREE
 *
 * Required minimal env vars:
 *   APP_ENV=production
 *   MONGODB_URI=<production MongoDB connection string>
 * Optional:
 *   FREE_PLAN_MONTHLY_CREDITS=5
 *   RAZORPAY_PROD_TEST_MODE_ENABLED=false
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import {
  CLEANUP_CONFIRM_TOKEN,
  parseCleanupUserIds,
  runProdTestCleanup,
} from '../services/prodTestCleanupService.js';

export function parseCliArgs(argv) {
  let userIdRaw = '';
  let seenUserIdFlag = false;
  let apply = false;
  let confirmToken = '';

  const assignUserId = (value) => {
    if (seenUserIdFlag) {
      throw new Error(
        'CLEANUP_INVALID_ARGS: Specify --user-id / --user-ids only once with a single MongoDB User ID.'
      );
    }
    seenUserIdFlag = true;
    userIdRaw = value;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') {
      apply = true;
    } else if (arg.startsWith('--user-id=')) {
      assignUserId(arg.slice('--user-id='.length));
    } else if (arg === '--user-id') {
      assignUserId(argv[i + 1] || '');
      i += 1;
    } else if (arg.startsWith('--user-ids=')) {
      assignUserId(arg.slice('--user-ids='.length));
    } else if (arg === '--user-ids') {
      assignUserId(argv[i + 1] || '');
      i += 1;
    } else if (arg.startsWith('--confirm=')) {
      confirmToken = arg.slice('--confirm='.length);
    } else if (arg === '--confirm') {
      confirmToken = argv[i + 1] || '';
      i += 1;
    } else {
      throw new Error(`CLEANUP_INVALID_ARGS: Unknown argument "${arg}".`);
    }
  }

  return {
    userId: parseCleanupUserIds(userIdRaw),
    apply,
    confirmToken,
  };
}

export async function main(argv = process.argv.slice(2), rawEnv = process.env) {
  const { userId, apply, confirmToken } = parseCliArgs(argv);

  const mongoUri = (rawEnv.MONGODB_URI || '').trim();
  if (!mongoUri) {
    throw new Error('CLEANUP_ENV_GUARD: MONGODB_URI is required.');
  }

  const appEnv = (rawEnv.APP_ENV || '').trim();
  const prodTestModeEnabled = rawEnv.RAZORPAY_PROD_TEST_MODE_ENABLED === 'true';
  const freeCredits =
    rawEnv.FREE_PLAN_MONTHLY_CREDITS !== undefined && rawEnv.FREE_PLAN_MONTHLY_CREDITS !== ''
      ? Number(rawEnv.FREE_PLAN_MONTHLY_CREDITS)
      : 5;

  if (!Number.isInteger(freeCredits) || freeCredits < 0) {
    throw new Error('CLEANUP_INVALID_CONFIG: FREE_PLAN_MONTHLY_CREDITS must be a non-negative integer.');
  }

  // Validate environment & confirmation guards BEFORE opening a DB connection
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

  await mongoose.connect(mongoUri);
  try {
    const summary = await runProdTestCleanup({
      userId,
      apply,
      confirmToken,
      freeCredits,
      appEnv,
      prodTestModeEnabled,
    });
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  } finally {
    await mongoose.disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main()
    .then((summary) => {
      if (summary.hasBlockedOrMissing) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(err?.message || err);
      process.exitCode = 1;
    });
}
