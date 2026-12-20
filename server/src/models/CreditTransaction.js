import mongoose from 'mongoose';

/**
 * Strictly immutable append-only audit ledger (`credit_transactions`).
 * Mutation/deletion hooks throw explicitly so reversal operations always write
 * new compensating entries rather than altering historical ledger rows.
 */
const creditTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    imageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Image',
      default: null,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    operationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProcessingOperation',
      default: null,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'signup_grant',
        'monthly_reset',
        'plan_upgrade',
        'plan_downgrade_expiry',
        'debit',
        'refund_on_failure',
      ],
    },
    operation: {
      type: String,
      required: true,
      enum: [
        'background_removal',
        'resize',
        'compress',
        'filter',
        'format_convert',
        'plan_allocation',
        'system',
      ],
    },
    amount: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isInteger(v) && v !== 0,
        message: 'Credit transaction amount must be a non-zero integer.',
      },
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
    },
    description: {
      type: String,
      required: true,
      maxlength: 255,
    },
    isTestMode: {
      type: Boolean,
      required: true,
      default: false,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

function rejectImmutableMutation() {
  throw new Error('IMMUTABLE_LEDGER_VIOLATION: CreditTransaction entries cannot be updated or deleted.');
}

creditTransactionSchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndDelete'],
  rejectImmutableMutation
);

creditTransactionSchema.index({ userId: 1, createdAt: -1 });
creditTransactionSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

export const CreditTransaction = mongoose.model('CreditTransaction', creditTransactionSchema);
