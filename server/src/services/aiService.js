import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Image } from '../models/Image.js';
import { ProcessingOperation } from '../models/ProcessingOperation.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { AppError } from '../utils/errors.js';
import { sanitizeFilename } from '../utils/sanitize.js';
import {
  deductCreditsForOperation,
  refundCreditsOnFailure,
  syncSubscriptionAndCredits,
} from './creditService.js';
import { formatImageDto } from './userService.js';

export function createAiService({ env, cloudinaryService, clearBackdropService } = {}) {
  async function finalizeImageAndCompleteOp({
    op,
    sourceImage,
    uploadResult,
    latencyMs = null,
    userId,
    creditCost,
    expectedLeaseOwner = null,
  }) {
    const session = await mongoose.startSession();
    let processedDoc;
    let remainingCredits = 0;

    try {
      await session.withTransaction(async () => {
        const resultImageId = new mongoose.Types.ObjectId();
        const opFilter = {
          _id: op._id,
          status: { $in: ['provider_completed', 'cloudinary_persisted'] },
        };
        if (expectedLeaseOwner) {
          opFilter.leaseOwner = expectedLeaseOwner;
        }

        const completedOp = await ProcessingOperation.findOneAndUpdate(
          opFilter,
          {
            $set: {
              status: 'completed',
              resultImageId,
              completedAt: new Date(),
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          },
          { returnDocument: 'after', session }
        );

        if (!completedOp) {
          throw new AppError(
            409,
            'OPERATION_LEASE_LOST',
            'Operation lease expired or was already settled before completion.'
          );
        }

        const baseName = sanitizeFilename(sourceImage.originalFilename).replace(/\.[^.]+$/, '');
        const [doc] = await Image.create(
          [
            {
              _id: resultImageId,
              ownerId: userId,
              parentImageId: sourceImage._id,
              assetRole: 'processed',
              processingType: 'background_removal',
              originalFilename: `${baseName}-cutout.png`,
              cloudinaryPublicId: uploadResult.public_id || op.processedPublicId,
              secureUrl: uploadResult.secure_url,
              thumbnailUrl: cloudinaryService.buildThumbnailUrl(
                uploadResult.public_id || op.processedPublicId,
                'png'
              ),
              format: 'png',
              mimeType: 'image/png',
              bytes: Number(uploadResult.bytes),
              width: Number(uploadResult.width || sourceImage.width),
              height: Number(uploadResult.height || sourceImage.height),
              hasTransparency: true,
              aiProviderMeta: { provider: 'clearbackdrop', latencyMs },
              status: 'ready',
            },
          ],
          { session }
        );

        const wallet = await UsageCredit.findOneAndUpdate(
          { userId },
          { $inc: { totalBgRemovalsCount: 1, totalEditsCount: 1 } },
          { returnDocument: 'after', session }
        );

        remainingCredits = wallet?.availableCredits ?? 0;
        processedDoc = doc;
      });
    } finally {
      await session.endSession();
    }

    return {
      processedImage: formatImageDto(processedDoc),
      credits: { deducted: creditCost, remaining: remainingCredits },
    };
  }

  async function failAndRefundOperation({ op, userId, sourceImage, err, expectedLeaseOwner = null }) {
    const code = err?.code || 'AI_PROVIDER_ERROR';
    const message = err?.message || 'Background removal failed. Your credit has been refunded.';

    const claimedForRefund = await ProcessingOperation.findOneAndUpdate(
      {
        _id: op._id,
        ...(expectedLeaseOwner ? { leaseOwner: expectedLeaseOwner } : {}),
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
          failureCode: code,
          failureMessage: message.slice(0, 500),
        },
      },
      { returnDocument: 'after' }
    );

    if (!claimedForRefund) {
      return;
    }

    // Best-effort cleanup of any deterministic Cloudinary artifact created before completion
    try {
      const resource = await cloudinaryService.fetchAssetResourceIfExists(op.processedPublicId);
      if (resource) {
        await cloudinaryService.destroyAsset(op.processedPublicId);
      }
    } catch {
      // Recovery worker guarantees cleanup/reconciliation if transient delete fails
    }

    const { transaction } = await refundCreditsOnFailure({
      userId,
      cost: op.creditCost,
      operationDocId: op._id,
      imageId: sourceImage?._id || op.sourceImageId,
      reason: `Auto-refunded AI credit (${code})`,
    });

    await ProcessingOperation.updateOne(
      {
        _id: op._id,
        ...(expectedLeaseOwner ? { leaseOwner: expectedLeaseOwner } : {}),
        status: 'refund_pending',
      },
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
  }

  async function removeBackground({ userId, imageId, idempotencyKey }) {
    const sourceImage = await Image.findOne({ _id: imageId, ownerId: userId, status: 'ready' });
    if (!sourceImage) {
      throw new AppError(404, 'IMAGE_NOT_FOUND', 'Source image not found.');
    }

    const requestKey = idempotencyKey?.trim() || crypto.randomUUID();
    const creditCost = env.CREDIT_COST_BG_REMOVAL;
    const now = new Date();

    // Check existing operation for { userId, requestKey } idempotency
    const existingOp = await ProcessingOperation.findOne({ userId, requestKey });
    if (existingOp) {
      if (existingOp.status === 'completed' && existingOp.resultImageId) {
        const [resultImg, wallet] = await Promise.all([
          Image.findById(existingOp.resultImageId),
          UsageCredit.findOne({ userId }),
        ]);
        if (resultImg) {
          return {
            statusCode: 200,
            payload: {
              originalImage: formatImageDto(sourceImage),
              processedImage: formatImageDto(resultImg),
              credits: { deducted: existingOp.creditCost, remaining: wallet?.availableCredits ?? 0 },
              operationId: existingOp.operationId,
            },
          };
        }
      }

      if (existingOp.status === 'refunded' || existingOp.status === 'failed_terminal') {
        throw new AppError(
          422,
          existingOp.failureCode || 'OPERATION_ALREADY_FAILED',
          existingOp.failureMessage || 'Previous request failed and its credit was refunded.'
        );
      }

      return {
        statusCode: 202,
        payload: {
          operationId: existingOp.operationId,
          status: existingOp.status,
          inProgress: true,
        },
      };
    }

    const operationId = crypto.randomUUID();
    const requestLeaseOwner = `http-${process.pid}-${operationId.slice(0, 8)}`;
    const processedPublicId = `${cloudinaryService.buildUserFolder(userId, 'processed')}/bgr-${operationId}`;
    const leaseExpiresAt = new Date(Date.now() + env.OPERATION_LEASE_TTL_MS);

    let op;
    try {
      op = await ProcessingOperation.create({
        operationId,
        userId,
        sourceImageId: sourceImage._id,
        requestKey,
        operationType: 'background_removal',
        creditCost,
        processedPublicId,
        status: 'initiated',
        leaseOwner: requestLeaseOwner,
        leaseExpiresAt,
        nextAttemptAt: now,
      });
    } catch (err) {
      if (err?.code === 11000) {
        // Concurrent identical request won the race; recurse cleanly into idempotency check
        return removeBackground({ userId, imageId, idempotencyKey: requestKey });
      }
      throw err;
    }

    // Transactionally synchronize subscription/credits + atomic $gte debit + update op state
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await syncSubscriptionAndCredits(userId, env, session);
        const { transaction } = await deductCreditsForOperation(
          {
            userId,
            cost: creditCost,
            operation: 'background_removal',
            operationDocId: op._id,
            imageId: sourceImage._id,
            description: `AI Background Removal — ${sourceImage.originalFilename}`,
          },
          session
        );

        await ProcessingOperation.updateOne(
          { _id: op._id },
          {
            $set: {
              status: 'credit_deducted',
              debitTransactionId: transaction._id,
            },
          },
          { session }
        );
      });
    } catch (err) {
      await session.endSession();
      if (err?.code === 'INSUFFICIENT_CREDITS') {
        await ProcessingOperation.updateOne(
          { _id: op._id },
          {
            $set: {
              status: 'failed_terminal',
              failureCode: 'INSUFFICIENT_CREDITS',
              failureMessage: err.message,
              completedAt: new Date(),
              leaseOwner: null,
              leaseExpiresAt: null,
            },
          }
        );
      } else {
        await ProcessingOperation.updateOne(
          { _id: op._id },
          {
            $set: {
              status: 'failed_terminal',
              failureCode: err?.code || 'DEBIT_ERROR',
              failureMessage: (err?.message || 'Credit reservation failed').slice(0, 500),
              completedAt: new Date(),
            },
          }
        );
      }
      throw err;
    }
    await session.endSession();

    // Call ClearBackdrop & persist output PNG cleanly; failure triggers durable idempotent refund
    try {
      const movedToProvider = await ProcessingOperation.findOneAndUpdate(
        { _id: op._id, leaseOwner: requestLeaseOwner, status: 'credit_deducted' },
        {
          $set: {
            status: 'provider_called',
            leaseExpiresAt: new Date(Date.now() + env.OPERATION_LEASE_TTL_MS),
          },
        },
        { returnDocument: 'after' }
      );
      if (!movedToProvider) {
        throw new AppError(409, 'OPERATION_LEASE_LOST', 'Operation lease expired prior to provider call.');
      }

      const inputUrl = cloudinaryService.buildInternalAiInputUrl(sourceImage.cloudinaryPublicId);
      const { outputBuffer, latencyMs } = await clearBackdropService.removeBackgroundFromUrl({
        sourceUrl: inputUrl,
        filename: sanitizeFilename(sourceImage.originalFilename),
      });

      const movedToCompleted = await ProcessingOperation.findOneAndUpdate(
        { _id: op._id, leaseOwner: requestLeaseOwner, status: 'provider_called' },
        {
          $set: {
            status: 'provider_completed',
            leaseExpiresAt: new Date(Date.now() + env.OPERATION_LEASE_TTL_MS),
          },
        },
        { returnDocument: 'after' }
      );
      if (!movedToCompleted) {
        throw new AppError(409, 'OPERATION_LEASE_LOST', 'Operation lease expired during provider processing.');
      }

      // Explicitly protect user credit if transparent PNG output exceeds Cloudinary storage limit
      if (outputBuffer.byteLength > env.maxUploadSizeBytes) {
        throw new AppError(
          422,
          'OUTPUT_EXCEEDS_STORAGE_LIMIT',
          `Transparent PNG output (${outputBuffer.byteLength} bytes) exceeds ${env.MAX_UPLOAD_SIZE_MB} MB storage limit. Credit has been refunded.`
        );
      }

      const uploadResult = await cloudinaryService.uploadBufferToCloudinary({
        buffer: outputBuffer,
        publicId: processedPublicId,
        format: 'png',
      });

      const movedToPersisted = await ProcessingOperation.findOneAndUpdate(
        { _id: op._id, leaseOwner: requestLeaseOwner, status: 'provider_completed' },
        { $set: { status: 'cloudinary_persisted' } },
        { returnDocument: 'after' }
      );
      if (!movedToPersisted) {
        const latest = await ProcessingOperation.findById(op._id);
        if (!latest || latest.status !== 'completed') {
          try {
            await cloudinaryService.destroyAsset(processedPublicId);
          } catch {
            // Recovery worker cleans up if transient delete fails
          }
        }
        throw new AppError(409, 'OPERATION_LEASE_LOST', 'Operation lease expired during upload persistence.');
      }

      const { processedImage, credits } = await finalizeImageAndCompleteOp({
        op,
        sourceImage,
        uploadResult,
        latencyMs,
        userId,
        creditCost,
        expectedLeaseOwner: requestLeaseOwner,
      });

      return {
        statusCode: 201,
        payload: {
          originalImage: formatImageDto(sourceImage),
          processedImage,
          credits,
          operationId: op.operationId,
        },
      };
    } catch (err) {
      if (err?.code !== 'OPERATION_LEASE_LOST') {
        await failAndRefundOperation({
          op,
          userId,
          sourceImage,
          err,
          expectedLeaseOwner: requestLeaseOwner,
        });
      }
      throw err;
    }
  }

  return { removeBackground, finalizeImageAndCompleteOp };
}
