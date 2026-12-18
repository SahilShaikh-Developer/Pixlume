import mongoose from 'mongoose';
import { Image } from '../models/Image.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { AppError } from '../utils/errors.js';
import { escapeRegex, sanitizeFilename } from '../utils/sanitize.js';
import { computeUserStorageUsedBytes, formatImageDto } from './userService.js';

export function createImageService({ cloudinaryService }) {
  return {
    async registerVerifiedUpload({ userId, cloudinaryPublicId, originalFilename }) {
      // Authoritatively inspects actual bytes/pixels/format/folder via Cloudinary Resource API
      // and destroys violating uploads BEFORE touching MongoDB.
      const verified = await cloudinaryService.verifyAndInspectUploadedAsset({
        userId,
        cloudinaryPublicId,
      });

      const existing = await Image.findOne({ cloudinaryPublicId: verified.cloudinaryPublicId });
      if (existing) {
        throw new AppError(409, 'DUPLICATE_ASSET', 'Image asset is already registered.');
      }

      const session = await mongoose.startSession();
      let createdDoc;
      try {
        await session.withTransaction(async () => {
          const [doc] = await Image.create(
            [
              {
                ownerId: userId,
                parentImageId: null,
                assetRole: 'original',
                processingType: 'upload',
                originalFilename: sanitizeFilename(originalFilename),
                cloudinaryPublicId: verified.cloudinaryPublicId,
                secureUrl: verified.secureUrl,
                thumbnailUrl: verified.thumbnailUrl,
                format: verified.format,
                mimeType: verified.mimeType,
                bytes: verified.bytes,
                width: verified.width,
                height: verified.height,
                hasTransparency: verified.hasTransparency,
                status: 'ready',
              },
            ],
            { session }
          );

          await UsageCredit.updateOne(
            { userId },
            { $inc: { totalUploadsCount: 1 } },
            { session }
          );
          createdDoc = doc;
        });
      } finally {
        await session.endSession();
      }

      return formatImageDto(createdDoc);
    },

    async listOwnedImages(
      userId,
      { page = 1, limit = 12, processingType = 'all', assetRole = 'all', search = '', sort = 'newest' } = {}
    ) {
      const filter = {
        ownerId: new mongoose.Types.ObjectId(userId),
        status: 'ready',
      };

      if (processingType && processingType !== 'all') {
        filter.processingType = processingType;
      }
      if (assetRole && assetRole !== 'all') {
        filter.assetRole = assetRole;
      }
      if (search && search.trim()) {
        filter.originalFilename = { $regex: escapeRegex(search.trim()), $options: 'i' };
      }

      const sortSpec =
        sort === 'oldest' ? { createdAt: 1 } : sort === 'largest' ? { bytes: -1 } : { createdAt: -1 };
      const skip = (page - 1) * limit;

      const [docs, totalItems, storageUsedBytes] = await Promise.all([
        Image.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
        Image.countDocuments(filter),
        computeUserStorageUsedBytes(new mongoose.Types.ObjectId(userId)),
      ]);

      return {
        images: docs.map(formatImageDto),
        meta: {
          page,
          limit,
          totalItems,
          totalPages: Math.max(1, Math.ceil(totalItems / limit)),
          storageUsedBytes,
        },
      };
    },

    async getOwnedImage(userId, imageId) {
      const doc = await Image.findOne({ _id: imageId, ownerId: userId, status: 'ready' });
      if (!doc) {
        throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
      }
      return formatImageDto(doc);
    },

    async getDownloadInfo(userId, imageId) {
      const doc = await Image.findOne({ _id: imageId, ownerId: userId, status: 'ready' });
      if (!doc) {
        throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
      }
      const cleanName = sanitizeFilename(doc.originalFilename);
      const downloadUrl = cloudinaryService.buildDownloadUrl(
        doc.cloudinaryPublicId,
        doc.format,
        cleanName
      );
      return {
        downloadUrl,
        filename: `pixlume-${cleanName}`,
        format: doc.format,
        bytes: doc.bytes,
      };
    },

    async deleteOwnedImage(userId, imageId) {
      const doc = await Image.findOne({ _id: imageId, ownerId: userId, status: 'ready' });
      if (!doc) {
        throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found.');
      }

      // Destroy Cloudinary asset FIRST, then soft-delete MongoDB document
      await cloudinaryService.destroyAsset(doc.cloudinaryPublicId);
      doc.status = 'deleted';
      doc.deletedAt = new Date();
      await doc.save();

      return { deletedId: doc._id.toString() };
    },
  };
}
