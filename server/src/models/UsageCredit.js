import mongoose from 'mongoose';

const usageCreditSchema = new mongoose.Schema(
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
    },
    availableCredits: {
      type: Number,
      required: true,
      min: 0,
    },
    monthlyAllowance: {
      type: Number,
      required: true,
      min: 0,
    },
    usedCreditsThisPeriod: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lifetimeCreditsUsed: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalUploadsCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalEditsCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalBgRemovalsCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    periodStart: {
      type: Date,
      required: true,
    },
    periodEnd: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

usageCreditSchema.index({ userId: 1 }, { unique: true });
usageCreditSchema.index({ periodEnd: 1 });

export const UsageCredit = mongoose.model('UsageCredit', usageCreditSchema);
