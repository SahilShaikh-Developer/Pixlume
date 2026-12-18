import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    googleId: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    role: {
      type: String,
      required: true,
      enum: ['user'],
      default: 'user',
    },
    accountStatus: {
      type: String,
      required: true,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
    },
    activeSubscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      default: null,
    },
    preferences: {
      theme: {
        type: String,
        enum: ['dark'],
        default: 'dark',
      },
      editorBackdrop: {
        type: String,
        enum: ['checkerboard', 'light', 'dark'],
        default: 'checkerboard',
      },
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.index({ googleId: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ accountStatus: 1 });

export const User = mongoose.model('User', userSchema);
