import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      default: null,
    },
    planCode: {
      type: String,
      required: true,
      enum: ['pro'],
    },
    grantedPeriodDays: {
      type: Number,
      required: true,
      default: 30,
    },
    periodStart: {
      type: Date,
      default: null,
    },
    periodEnd: {
      type: Date,
      default: null,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      default: 'INR',
    },
    provider: {
      type: String,
      required: true,
      enum: ['razorpay'],
      default: 'razorpay',
    },
    environmentMode: {
      type: String,
      required: true,
      enum: ['test', 'live'],
      default: 'test',
    },
    isProductionTestTransaction: {
      type: Boolean,
      required: true,
      default: false,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      default: undefined,
    },
    clientSignatureVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    webhookVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    creditsGranted: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    creditsGrantedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: ['created', 'attempted', 'captured', 'failed', 'refunded'],
      default: 'created',
    },
    receiptNumber: {
      type: String,
      required: true,
      trim: true,
    },
    failureReason: {
      type: String,
      maxlength: 500,
      default: null,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ razorpayOrderId: 1 }, { unique: true });
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ receiptNumber: 1 }, { unique: true });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, environmentMode: 1, createdAt: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
