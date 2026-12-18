import mongoose from 'mongoose';

/**
 * [PROPOSED TECHNICAL ADDITION - 9th Collection]
 * Persistent durable state machine for AI operations so crashes after deduction,
 * mid-provider call, pre-persistence, during refunds, or duplicate client retries
 * are cleanly healed by recoveryWorker without mutating CreditTransaction rows.
 */
const processingOperationSchema = new mongoose.Schema(
  {
    operationId: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sourceImageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Image',
      required: true,
    },
    requestKey: {
      type: String,
      required: true,
      trim: true,
    },
    operationType: {
      type: String,
      required: true,
      enum: ['background_removal'],
      default: 'background_removal',
    },
    creditCost: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    debitTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CreditTransaction',
      default: null,
    },
    refundTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CreditTransaction',
      default: null,
    },
    processedPublicId: {
      type: String,
      required: true,
      trim: true,
    },
    resultImageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Image',
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: [
        'initiated',
        'credit_deducted',
        'provider_called',
        'provider_completed',
        'cloudinary_persisted',
        'completed',
        'refund_pending',
        'refunded',
        'failed_terminal',
      ],
      default: 'initiated',
    },
    leaseOwner: {
      type: String,
      default: null,
    },
    leaseExpiresAt: {
      type: Date,
      default: null,
    },
    attemptCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    nextAttemptAt: {
      type: Date,
      default: Date.now,
    },
    failureCode: {
      type: String,
      default: null,
    },
    failureMessage: {
      type: String,
      maxlength: 500,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

processingOperationSchema.index({ operationId: 1 }, { unique: true });
processingOperationSchema.index({ userId: 1, requestKey: 1 }, { unique: true });
processingOperationSchema.index({ status: 1, leaseExpiresAt: 1, nextAttemptAt: 1 });
processingOperationSchema.index({ userId: 1, createdAt: -1 });

export const ProcessingOperation = mongoose.model(
  'ProcessingOperation',
  processingOperationSchema
);
