import mayaAvatarUrl from '../../assets/maya-avatar.svg';
import headphonesCutoutUrl from '../../assets/headphones-cutout.svg';
import sneakerCampaignUrl from '../../assets/sneaker-campaign.svg';
import lookbookEditorialUrl from '../../assets/lookbook-editorial.svg';
import watchMacroUrl from '../../assets/watch-macro.svg';
import carafeWarmUrl from '../../assets/carafe-warm.svg';
import portraitOriginalUrl from '../../assets/portrait-original.svg';
import portraitCutoutUrl from '../../assets/portrait-cutout.svg';
import cameraOriginalUrl from '../../assets/camera-original.svg';
import cameraCutoutUrl from '../../assets/camera-cutout.svg';
import { envConfig } from '../../config/env.js';

const NOW = Date.now();
const HOUR = 3600_000;
const DAY = 24 * HOUR;

function isoAgo(ms) {
  return new Date(NOW - ms).toISOString();
}

function readMockCookieFlag() {
  try {
    return typeof window !== 'undefined' && window.sessionStorage?.getItem('pixlume_mock_cookie') === '1';
  } catch {
    return false;
  }
}

export function writeMockCookieFlag(enabled) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (enabled) {
      window.sessionStorage.setItem('pixlume_mock_cookie', '1');
    } else {
      window.sessionStorage.removeItem('pixlume_mock_cookie');
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function createInitialMockState() {
  const userId = '675f00112233445566778899';
  const freeSubId = '675f00112233445566778801';

  return {
    csrfToken: 'mock_csrf_token_pixlume_dev_001',
    hasRefreshCookie: readMockCookieFlag(),
    refreshCounter: 1,
    activeAccessToken: null,
    forcedErrorScenario: null, // '429' | '422_OUTPUT_LIMIT' | '504' | null

    user: {
      id: userId,
      googleId: 'google-oauth-maya-102938',
      email: 'maya@pixlume.ai',
      emailVerified: true,
      displayName: 'Maya Lin',
      avatarUrl: mayaAvatarUrl,
      role: 'user',
      accountStatus: 'active',
      activeSubscriptionId: freeSubId,
      preferences: {
        theme: 'dark',
        editorBackdrop: 'checkerboard',
      },
      createdAt: isoAgo(28 * DAY),
    },

    subscription: {
      id: freeSubId,
      planCode: 'free',
      status: 'active',
      currentPeriodStart: isoAgo(16 * DAY),
      currentPeriodEnd: null,
      manualRenewalOnly: true,
    },

    credits: {
      planCode: 'free',
      availableCredits: 4,
      monthlyAllowance: 5,
      usedCreditsThisPeriod: 1,
      lifetimeCreditsUsed: 6,
      totalUploadsCount: 8,
      totalEditsCount: 5,
      totalBgRemovalsCount: 2,
      periodStart: isoAgo(16 * DAY),
      periodEnd: new Date(NOW + 14 * DAY).toISOString(),
    },

    pendingUploads: {},

    images: [
      {
        id: '675f10000000000000000001',
        ownerId: userId,
        parentImageId: '675f10000000000000000000',
        assetRole: 'processed',
        processingType: 'background_removal',
        originalFilename: 'studio-headphones-cutout.png',
        cloudinaryPublicId: `pixlume/development/users/${userId}/processed/headphones-cutout`,
        secureUrl: headphonesCutoutUrl,
        thumbnailUrl: headphonesCutoutUrl,
        format: 'png',
        mimeType: 'image/png',
        bytes: 1_887_436,
        width: 2048,
        height: 1536,
        hasTransparency: true,
        status: 'ready',
        createdAt: isoAgo(2 * HOUR),
      },
      {
        id: '675f10000000000000000002',
        ownerId: userId,
        parentImageId: '675f10000000000000000000',
        assetRole: 'processed',
        processingType: 'compress',
        originalFilename: 'sneaker-campaign-04.jpg',
        cloudinaryPublicId: `pixlume/development/users/${userId}/processed/sneaker-compressed`,
        secureUrl: sneakerCampaignUrl,
        thumbnailUrl: sneakerCampaignUrl,
        format: 'jpg',
        mimeType: 'image/jpeg',
        bytes: 634_880,
        width: 2400,
        height: 1800,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(5 * HOUR),
      },
      {
        id: '675f10000000000000000003',
        ownerId: userId,
        parentImageId: '675f10000000000000000000',
        assetRole: 'processed',
        processingType: 'resize',
        originalFilename: 'lookbook-editorial-08.jpg',
        cloudinaryPublicId: `pixlume/development/users/${userId}/processed/lookbook-square`,
        secureUrl: lookbookEditorialUrl,
        thumbnailUrl: lookbookEditorialUrl,
        format: 'jpg',
        mimeType: 'image/jpeg',
        bytes: 962_560,
        width: 1080,
        height: 1080,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(1 * DAY),
      },
      {
        id: '675f10000000000000000004',
        ownerId: userId,
        parentImageId: '675f10000000000000000000',
        assetRole: 'processed',
        processingType: 'format_convert',
        originalFilename: 'watch-macro-02.webp',
        cloudinaryPublicId: `pixlume/development/users/${userId}/processed/watch-webp`,
        secureUrl: watchMacroUrl,
        thumbnailUrl: watchMacroUrl,
        format: 'webp',
        mimeType: 'image/webp',
        bytes: 419_840,
        width: 2048,
        height: 2048,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(2 * DAY),
      },
      {
        id: '675f10000000000000000005',
        ownerId: userId,
        parentImageId: '675f10000000000000000000',
        assetRole: 'processed',
        processingType: 'filter',
        originalFilename: 'carafe-editorial-warm.png',
        cloudinaryPublicId: `pixlume/development/users/${userId}/processed/carafe-warm`,
        secureUrl: carafeWarmUrl,
        thumbnailUrl: carafeWarmUrl,
        format: 'png',
        mimeType: 'image/png',
        bytes: 1_468_006,
        width: 1920,
        height: 1280,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(4 * DAY),
      },
      {
        id: '675f10000000000000000006',
        ownerId: userId,
        parentImageId: null,
        assetRole: 'original',
        processingType: 'upload',
        originalFilename: 'portrait-studio-raw.png',
        cloudinaryPublicId: `pixlume/development/users/${userId}/originals/portrait-studio-raw`,
        secureUrl: portraitOriginalUrl,
        thumbnailUrl: portraitOriginalUrl,
        format: 'png',
        mimeType: 'image/png',
        bytes: 3_145_728,
        width: 2400,
        height: 1800,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(6 * DAY),
      },
      {
        id: '675f10000000000000000007',
        ownerId: userId,
        parentImageId: null,
        assetRole: 'original',
        processingType: 'upload',
        originalFilename: 'camera-studio-01.png',
        cloudinaryPublicId: `pixlume/development/users/${userId}/originals/camera-studio-01`,
        secureUrl: cameraOriginalUrl,
        thumbnailUrl: cameraOriginalUrl,
        format: 'png',
        mimeType: 'image/png',
        bytes: 1_468_006,
        width: 2400,
        height: 1800,
        hasTransparency: false,
        status: 'ready',
        createdAt: isoAgo(7 * DAY),
      },
    ],

    cutoutPairings: {
      [portraitOriginalUrl]: portraitCutoutUrl,
      [cameraOriginalUrl]: cameraCutoutUrl,
      [watchMacroUrl]: headphonesCutoutUrl,
      [carafeWarmUrl]: portraitCutoutUrl,
    },

    payments: [],
    pendingOrders: {},

    transactions: [
      {
        id: 'tx_003',
        type: 'debit',
        operation: 'background_removal',
        amount: -1,
        balanceAfter: 4,
        description: 'AI Background Removal — studio-headphones-cutout.png',
        imageId: '675f10000000000000000001',
        assetName: 'studio-headphones-cutout.png',
        createdAt: isoAgo(2 * HOUR),
      },
      {
        id: 'tx_002',
        type: 'signup_grant',
        operation: 'account_provisioning',
        amount: 5,
        balanceAfter: 5,
        description: 'Free Plan Monthly Credit Grant',
        imageId: null,
        assetName: 'free-starter-tier',
        createdAt: isoAgo(16 * DAY),
      },
    ],
  };
}

let store = createInitialMockState();

export function getMockStore() {
  return store;
}

export function resetMockStore() {
  store = createInitialMockState();
  return store;
}

export function computeStorageUsedBytes(state = store) {
  return state.images
    .filter((img) => img.status === 'ready')
    .reduce((sum, img) => sum + (Number(img.bytes) || 0), 0);
}

/**
 * Mirrors backend syncSubscriptionAndCredits() inside mock mode:
 * downgrades expired Pro back to active Free (5 credits) cleanly.
 */
export function syncMockSubscriptionAndCredits() {
  const now = Date.now();
  const { subscription, credits, user, transactions } = store;

  if (
    subscription.planCode === 'pro' &&
    subscription.status === 'active' &&
    subscription.currentPeriodEnd &&
    new Date(subscription.currentPeriodEnd).getTime() < now
  ) {
    const expiredId = subscription.id;
    const freeSubId = `sub_free_${now}`;
    const nowIso = new Date(now).toISOString();

    store.subscription = {
      id: freeSubId,
      planCode: 'free',
      status: 'active',
      currentPeriodStart: nowIso,
      currentPeriodEnd: null,
      manualRenewalOnly: true,
    };
    user.activeSubscriptionId = freeSubId;

    credits.planCode = 'free';
    credits.availableCredits = 5;
    credits.monthlyAllowance = 5;
    credits.usedCreditsThisPeriod = 0;
    credits.periodStart = nowIso;
    credits.periodEnd = new Date(now + 30 * DAY).toISOString();

    transactions.unshift({
      id: `tx_downgrade_${expiredId}`,
      type: 'plan_downgrade_expiry',
      operation: 'subscription_expiry',
      amount: 5,
      balanceAfter: 5,
      description: '30-day Pro period expired — returned to Free plan (5 credits)',
      imageId: null,
      assetName: 'free-plan-reset',
      createdAt: nowIso,
    });
  }
}

export function makeMockResponse(config, status, payload) {
  return {
    data: payload,
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'Error',
    headers: { 'content-type': 'application/json' },
    config,
  };
}

export function makeMockError(config, status, code, message, details) {
  const error = new Error(message);
  error.config = config;
  error.response = makeMockResponse(config, status, {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
  return error;
}

export function getActiveLimitsFromEnv() {
  return {
    maxFileSizeBytes: envConfig.maxUploadSizeBytes,
    maxPixels: envConfig.maxUploadPixels,
    maxUploadSizeMb: envConfig.maxUploadSizeMb,
    maxUploadMegapixels: envConfig.maxUploadMegapixels,
  };
}
