import crypto from 'node:crypto';
import { isDatabaseConnected } from '../config/db.js';
import { CreditTransaction } from '../models/CreditTransaction.js';
import { Image } from '../models/Image.js';
import { ProcessingOperation } from '../models/ProcessingOperation.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { refundCreditsOnFailure } from '../services/creditService.js';

/**
 * DB-backed recovery worker healing:
 * 1. Crashes after credit deduction (`credit_deducted`)
 * 2. Crashes during ClearBackdrop processing (`provider_called`)
 * 3. Crashes after ClearBackdrop response / before Cloudinary & DB persistence (`provider_completed`, `cloudinary_persisted`)
 * 4. Crashes mid-refund (`refund_pending`)
 * 5. Stalled / interrupted `WebhookEvent` deliveries (`received`, `processing`, `failed_retryable`)
 */
export function createRecoveryWorker({
  env,
  cloudinaryService,
  aiService,
  razorpayService,
  logger = console,
} = {}) {
  let timer = null;
  let running = false;
  let sweeping = false;
  let activeSweepPromise = null;
  const workerOwner = `recovery-worker-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;

  async function settleOperationRefund(op, reasonCode) {
    const claimed = await ProcessingOperation.findOneAndUpdate(
      {
        _id: op._id,
        leaseOwner: workerOwner,
        status: {
          $in: [
            'initiated',
            'credit_deducted',
            'provider_called',
            'provider_completed',
            'cloudinary_persisted',
            'refund_pending',
          ],
        },
      },
      {
        $set: {
          status: 'refund_pending',
          failureCode: op.failureCode || reasonCode,
          failureMessage:
            op.failureMessage || `Recovered interrupted operation (${op.status}) cleanly.`,
        },
      },
      { returnDocument: 'after' }
    );

    if (!claimed) {
      return 'ignored';
    }

    const sourceImg = await Image.findById(op.sourceImageId);
    const res = await cloudinaryService.fetchAssetResourceIfExists(op.processedPublicId);
    if (res) {
      await cloudinaryService.destroyAsset(op.processedPublicId);
    }

    const { transaction } = await refundCreditsOnFailure({
      userId: op.userId,
      cost: op.creditCost,
      operationDocId: op._id,
      imageId: sourceImg?._id || op.sourceImageId,
      reason: `Recovery worker auto-refund (${reasonCode})`,
    });

    await ProcessingOperation.updateOne(
      { _id: op._id, leaseOwner: workerOwner, status: 'refund_pending' },
      {
        $set: {
          status: 'refunded',
          refundTransactionId: transaction?._id || null,
          completedAt: new Date(),
          leaseOwner: null,
          leaseExpiresAt: null,
        },
      }
    );
    return 'refunded';
  }

  async function recoverSingleOperation(op) {
    if (op.status === 'initiated') {
      const existingDebit = await CreditTransaction.findOne({
        idempotencyKey: `deduct:${op._id.toString()}`,
      });
      if (!existingDebit) {
        await ProcessingOperation.updateOne(
          { _id: op._id, leaseOwner: workerOwner, status: 'initiated' },
          {
            $set: {
              status: 'failed_terminal',
              failureCode: 'CRASHED_BEFORE_DEBIT',
              failureMessage: 'Process terminated prior to credit deduction.',
              completedAt: new Date(),
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          }
        );
        return 'failed_terminal';
      }
      return settleOperationRefund(op, 'CRASHED_AFTER_DEBIT');
    }

    if (op.status === 'credit_deducted' || op.status === 'provider_called' || op.status === 'provider_completed') {
      // Check if an output was unexpectedly already uploaded to deterministic processedPublicId
      const existingUpload = await cloudinaryService.fetchAssetResourceIfExists(op.processedPublicId);
      if (existingUpload && existingUpload.bytes <= env.maxUploadSizeBytes && op.status === 'provider_completed') {
        const sourceImage = await Image.findById(op.sourceImageId);
        if (sourceImage && sourceImage.status === 'ready') {
          await aiService.finalizeImageAndCompleteOp({
            op,
            sourceImage,
            uploadResult: existingUpload,
            userId: op.userId,
            creditCost: op.creditCost,
            expectedLeaseOwner: workerOwner,
          });
          return 'completed';
        }
      }

      return settleOperationRefund(op, `CRASHED_AT_${op.status.toUpperCase()}`);
    }

    if (op.status === 'cloudinary_persisted') {
      const existingUpload = await cloudinaryService.fetchAssetResourceIfExists(op.processedPublicId);
      const sourceImage = await Image.findById(op.sourceImageId);
      if (
        existingUpload &&
        existingUpload.bytes <= env.maxUploadSizeBytes &&
        sourceImage &&
        sourceImage.status === 'ready'
      ) {
        await aiService.finalizeImageAndCompleteOp({
          op,
          sourceImage,
          uploadResult: existingUpload,
          userId: op.userId,
          creditCost: op.creditCost,
          expectedLeaseOwner: workerOwner,
        });
        return 'completed';
      }

      return settleOperationRefund(op, 'CLOUDINARY_PERSISTENCE_INCOMPLETE');
    }

    if (op.status === 'refund_pending') {
      return settleOperationRefund(op, op.failureCode || 'CRASHED_DURING_REFUND');
    }

    return 'ignored';
  }

  async function sweepStaleOperations(now = new Date()) {
    const recovered = [];
    const leaseUntil = new Date(now.getTime() + env.OPERATION_LEASE_TTL_MS);

    for (let i = 0; i < 25; i += 1) {
      const op = await ProcessingOperation.findOneAndUpdate(
        {
          status: {
            $in: [
              'initiated',
              'credit_deducted',
              'provider_called',
              'provider_completed',
              'cloudinary_persisted',
              'refund_pending',
            ],
          },
          $or: [{ leaseExpiresAt: null }, { leaseExpiresAt: { $lte: now } }],
          nextAttemptAt: { $lte: now },
        },
        {
          $set: { leaseOwner: workerOwner, leaseExpiresAt: leaseUntil },
          $inc: { attemptCount: 1 },
        },
        { returnDocument: 'after' }
      );

      if (!op) break;

      try {
        const outcome = await recoverSingleOperation(op);
        recovered.push({ operationId: op.operationId, from: op.status, outcome });
      } catch (err) {
        logger.error?.(`[recoveryWorker] operation ${op.operationId} sweep error:`, err?.message || err);
        await ProcessingOperation.updateOne(
          { _id: op._id, leaseOwner: workerOwner },
          {
            $set: {
              leaseOwner: null,
              leaseExpiresAt: null,
              nextAttemptAt: new Date(Date.now() + 5000),
              failureMessage: (err?.message || 'Transient recovery failure').slice(0, 500),
            },
          }
        );
        recovered.push({ operationId: op.operationId, from: op.status, outcome: 'retry_scheduled' });
      }
    }

    return recovered;
  }

  async function sweepPendingWebhooks(now = new Date()) {
    const recovered = [];
    const leaseUntil = new Date(now.getTime() + env.OPERATION_LEASE_TTL_MS);

    for (let i = 0; i < 25; i += 1) {
      const eventDoc = await WebhookEvent.findOneAndUpdate(
        {
          signatureVerified: true,
          processingStatus: { $in: ['received', 'processing', 'failed_retryable'] },
          $or: [{ leaseExpiresAt: null }, { leaseExpiresAt: { $lte: now } }],
          nextAttemptAt: { $lte: now },
        },
        {
          $set: {
            processingStatus: 'processing',
            leaseOwner: workerOwner,
            leaseExpiresAt: leaseUntil,
          },
          $inc: { attemptCount: 1 },
        },
        { returnDocument: 'after' }
      );

      if (!eventDoc) break;

      try {
        const res = await razorpayService.processWebhookEventRecord(eventDoc);
        recovered.push({ eventId: eventDoc.eventId, processed: res.processed });
      } catch (err) {
        logger.error?.(`[recoveryWorker] webhook ${eventDoc.eventId} sweep error:`, err?.message || err);
        await WebhookEvent.updateOne(
          { _id: eventDoc._id, leaseOwner: workerOwner },
          {
            $set: {
              processingStatus: 'failed_retryable',
              leaseOwner: null,
              leaseExpiresAt: null,
              nextAttemptAt: new Date(Date.now() + 5000),
              errorMessage: (err?.message || 'Transient webhook recovery error').slice(0, 500),
            },
          }
        );
        recovered.push({ eventId: eventDoc.eventId, processed: false });
      }
    }

    return recovered;
  }

  async function sweepOnce(now = new Date()) {
    if (sweeping || !isDatabaseConnected()) {
      return activeSweepPromise || { operations: [], webhooks: [] };
    }
    sweeping = true;
    activeSweepPromise = (async () => {
      try {
        const operations = await sweepStaleOperations(now);
        const webhooks = await sweepPendingWebhooks(now);
        return { operations, webhooks };
      } catch (err) {
        logger.error?.('[recoveryWorker] sweep error:', err?.message || err);
        return { operations: [], webhooks: [] };
      } finally {
        sweeping = false;
        activeSweepPromise = null;
      }
    })();
    return activeSweepPromise;
  }

  function start() {
    if (running) return;
    running = true;
    timer = setInterval(() => {
      sweepOnce();
    }, env.RECOVERY_SWEEP_INTERVAL_MS);
    timer.unref?.();
  }

  function stop() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    return activeSweepPromise || Promise.resolve();
  }

  return {
    start,
    stop,
    isRunning: () => running,
    isSweeping: () => sweeping,
    sweepOnce,
  };
}
