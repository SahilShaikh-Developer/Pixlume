import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    planCode: {
      type: String,
      required: true,
      enum: ['free', 'pro'],
      default: 'free',
    },
    status: {
      type: String,
      required: true,
      enum: ['active', 'expired'],
      default: 'active',
    },
    currentPeriodStart: {
      type: Date,
      required: true,
    },
    currentPeriodEnd: {
      type: Date,
      default: null,
    },
    lastPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    paymentMode: {
      type: String,
      enum: ['test', 'live', null],
      default: null,
    },
  },
  { timestamps: true }
);

// Enforces at most one 'active' subscription per user across concurrent upgrade/downgrade writes
subscriptionSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
subscriptionSchema.index({ userId: 1, status: 1 });
subscriptionSchema.index({ currentPeriodEnd: 1, status: 1 });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
