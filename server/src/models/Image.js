import mongoose from 'mongoose';

const imageSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    parentImageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Image',
      default: null,
    },
    assetRole: {
      type: String,
      required: true,
      enum: ['original', 'processed'],
    },
    processingType: {
      type: String,
      required: true,
      enum: ['upload', 'background_removal', 'resize', 'compress', 'filter', 'format_convert'],
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 255,
    },
    cloudinaryPublicId: {
      type: String,
      required: true,
      trim: true,
    },
    secureUrl: {
      type: String,
      required: true,
    },
    thumbnailUrl: {
      type: String,
      required: true,
    },
    format: {
      type: String,
      required: true,
      lowercase: true,
      enum: ['jpg', 'jpeg', 'png', 'webp'],
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['image/jpeg', 'image/png', 'image/webp'],
    },
    bytes: {
      type: Number,
      required: true,
      min: 1,
    },
    width: {
      type: Number,
      required: true,
      min: 1,
    },
    height: {
      type: Number,
      required: true,
      min: 1,
    },
    hasTransparency: {
      type: Boolean,
      required: true,
      default: false,
    },
    transformationParams: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    aiProviderMeta: {
      provider: { type: String, default: null },
      latencyMs: { type: Number, default: null },
    },
    status: {
      type: String,
      required: true,
      enum: ['ready', 'deleted'],
      default: 'ready',
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

imageSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
imageSchema.index({ ownerId: 1, processingType: 1, status: 1, createdAt: -1 });
imageSchema.index({ cloudinaryPublicId: 1 }, { unique: true });
imageSchema.index({ parentImageId: 1 });

export const Image = mongoose.model('Image', imageSchema);
