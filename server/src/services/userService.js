import { Image } from '../models/Image.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { syncSubscriptionAndCredits } from './creditService.js';

export function formatImageDto(img) {
  return {
    id: img._id.toString(),
    ownerId: img.ownerId.toString(),
    parentImageId: img.parentImageId ? img.parentImageId.toString() : null,
    assetRole: img.assetRole,
    processingType: img.processingType,
    originalFilename: img.originalFilename,
    cloudinaryPublicId: img.cloudinaryPublicId,
    secureUrl: img.secureUrl,
    thumbnailUrl: img.thumbnailUrl,
    format: img.format,
    mimeType: img.mimeType,
    bytes: img.bytes,
    width: img.width,
    height: img.height,
    hasTransparency: img.hasTransparency,
    transformationParams: img.transformationParams || null,
    aiProviderMeta: img.aiProviderMeta || null,
    createdAt: img.createdAt,
  };
}

export async function computeUserStorageUsedBytes(userId) {
  const agg = await Image.aggregate([
    { $match: { ownerId: userId, status: 'ready' } },
    { $group: { _id: null, totalBytes: { $sum: '$bytes' } } },
  ]);
  return agg[0]?.totalBytes || 0;
}

export function createUserService(env) {
  return {
    async getProfile(userId) {
      const user = await User.findById(userId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      return {
        id: user._id.toString(),
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        preferences: {
          theme: user.preferences?.theme || 'dark',
          editorBackdrop: user.preferences?.editorBackdrop || 'checkerboard',
        },
        createdAt: user.createdAt,
      };
    },

    async updateProfile(userId, payload) {
      const user = await User.findById(userId);
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');

      if (payload.displayName !== undefined) {
        user.displayName = payload.displayName.trim();
      }
      if (payload.preferences !== undefined) {
        user.preferences = {
          theme: payload.preferences.theme || user.preferences?.theme || 'dark',
          editorBackdrop:
            payload.preferences.editorBackdrop || user.preferences?.editorBackdrop || 'checkerboard',
        };
      }

      await user.save();

      return {
        id: user._id.toString(),
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        preferences: user.preferences,
        createdAt: user.createdAt,
      };
    },

    async getDashboardSummary(userDoc) {
      const [{ subscription, credits }, storageUsedBytes, recentDocs] = await Promise.all([
        syncSubscriptionAndCredits(userDoc._id, env),
        computeUserStorageUsedBytes(userDoc._id),
        Image.find({ ownerId: userDoc._id, status: 'ready' })
          .sort({ createdAt: -1 })
          .limit(8)
          .lean(),
      ]);

      return {
        user: {
          id: userDoc._id.toString(),
          displayName: userDoc.displayName,
          email: userDoc.email,
          avatarUrl: userDoc.avatarUrl,
        },
        credits: {
          planCode: credits.planCode,
          availableCredits: credits.availableCredits,
          monthlyAllowance: credits.monthlyAllowance,
          usedCreditsThisPeriod: credits.usedCreditsThisPeriod,
          lifetimeCreditsUsed: credits.lifetimeCreditsUsed,
          periodStart: credits.periodStart,
          periodEnd: credits.periodEnd,
        },
        subscription: {
          id: subscription._id.toString(),
          planCode: subscription.planCode,
          status: subscription.status,
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd: subscription.currentPeriodEnd,
          manualRenewalOnly: true,
        },
        stats: {
          totalUploadsCount: credits.totalUploadsCount,
          totalEditsCount: credits.totalEditsCount,
          totalBgRemovalsCount: credits.totalBgRemovalsCount,
          storageUsedBytes,
        },
        recentImages: recentDocs.map(formatImageDto),
      };
    },
  };
}
