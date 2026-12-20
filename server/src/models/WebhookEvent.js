import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      required: true,
      enum: ['razorpay'],
      default: 'razorpay',
    },
    eventId: {
      type: String,
      required: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      default: null,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    rawBodyHash: {
      type: String,
      required: true,
    },
    payloadSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    signatureVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    environmentMode: {
      type: String,
      enum: ['test', 'live', null],
      default: null,
    },
    processingStatus: {
      type: String,
      required: true,
      enum: ['received', 'processing', 'processed', 'failed_retryable', 'failed_terminal'],
      default: 'received',
    },
    attemptCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    leaseOwner: {
      type: String,
      default: null,
    },
    leaseExpiresAt: {
      type: Date,
      default: null,
    },
    nextAttemptAt: {
      type: Date,
      default: Date.now,
    },
    errorMessage: {
      type: String,
      maxlength: 500,
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });
webhookEventSchema.index({ razorpayOrderId: 1 });
webhookEventSchema.index({ processingStatus: 1, leaseExpiresAt: 1, nextAttemptAt: 1 });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
