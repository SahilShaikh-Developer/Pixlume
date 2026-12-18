import {
  ALLOWED_UPLOAD_MIME_TYPES,
  COMPRESSION_PRESETS,
  CONVERT_FORMAT_OPTIONS,
  CROP_MODES,
  DEFAULT_FILTER_VALUES,
  RESIZER_LIMITS,
  RESIZER_PRESETS,
} from '../../config/constants.js';
import portraitCutoutUrl from '../../assets/portrait-cutout.svg';
import {
  computeStorageUsedBytes,
  getActiveLimitsFromEnv,
  getMockStore,
  makeMockError,
  makeMockResponse,
  syncMockSubscriptionAndCredits,
} from './mockStore.js';
import { requireMockAuth } from './mockAuthAdapter.js';

function findOwnedImage(state, imageId, config) {
  const image = state.images.find(
    (img) => img.id === imageId && img.ownerId === state.user.id && img.status === 'ready'
  );
  if (!image) {
    throw makeMockError(config, 404, 'IMAGE_NOT_FOUND', 'Image could not be found.');
  }
  return image;
}

function getTargetFormatFromFilename(mimeType, filename) {
  if (mimeType === 'image/png' || filename?.toLowerCase().endsWith('.png')) return 'png';
  if (mimeType === 'image/webp' || filename?.toLowerCase().endsWith('.webp')) return 'webp';
  return 'jpg';
}

export function handleMockUserAndImageRoute(method, path, query, config, body) {
  // User Profile & Dashboard
  if (method === 'GET' && path === '/users/profile') {
    const state = requireMockAuth(config);
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        user: {
          id: state.user.id,
          email: state.user.email,
          displayName: state.user.displayName,
          avatarUrl: state.user.avatarUrl,
          preferences: { ...state.user.preferences },
        },
      },
    });
  }

  if (method === 'PATCH' && path === '/users/profile') {
    const state = requireMockAuth(config);
    const allowedTopKeys = new Set(['displayName', 'preferences']);
    const incomingKeys = Object.keys(body || {});
    const disallowed = incomingKeys.filter((k) => !allowedTopKeys.has(k));
    if (disallowed.length > 0) {
      throw makeMockError(
        config,
        400,
        'VALIDATION_ERROR',
        `Unsupported or read-only profile fields: ${disallowed.join(', ')}`
      );
    }

    if (body?.displayName !== undefined) {
      const trimmed = String(body.displayName).trim();
      if (!trimmed || trimmed.length > 80) {
        throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Display name must be 1 to 80 characters.');
      }
      state.user.displayName = trimmed;
    }

    if (body?.preferences !== undefined) {
      const prefKeys = Object.keys(body.preferences || {});
      const badPref = prefKeys.filter((k) => !['theme', 'editorBackdrop'].includes(k));
      if (badPref.length > 0) {
        throw makeMockError(
          config,
          400,
          'VALIDATION_ERROR',
          `Unsupported preferences: ${badPref.join(', ')}`
        );
      }
      if (body.preferences.theme !== undefined && body.preferences.theme !== 'dark') {
        throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Only dark theme is supported in the MVP.');
      }
      if (
        body.preferences.editorBackdrop !== undefined &&
        !['checkerboard', 'light', 'dark'].includes(body.preferences.editorBackdrop)
      ) {
        throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Invalid editor backdrop preference.');
      }
      state.user.preferences = {
        ...state.user.preferences,
        ...body.preferences,
      };
    }

    return makeMockResponse(config, 200, {
      success: true,
      data: {
        user: {
          id: state.user.id,
          email: state.user.email,
          displayName: state.user.displayName,
          avatarUrl: state.user.avatarUrl,
          preferences: { ...state.user.preferences },
        },
      },
    });
  }

  if (method === 'GET' && path === '/dashboard/summary') {
    const state = requireMockAuth(config);
    syncMockSubscriptionAndCredits();
    const recentImages = state.images
      .filter((img) => img.status === 'ready')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 8);

    return makeMockResponse(config, 200, {
      success: true,
      data: {
        user: {
          id: state.user.id,
          displayName: state.user.displayName,
          email: state.user.email,
          avatarUrl: state.user.avatarUrl,
        },
        credits: { ...state.credits },
        subscription: { ...state.subscription },
        stats: {
          totalUploadsCount: state.credits.totalUploadsCount,
          totalEditsCount: state.credits.totalEditsCount,
          totalBgRemovalsCount: state.credits.totalBgRemovalsCount,
          storageUsedBytes: computeStorageUsedBytes(state),
        },
        recentImages,
      },
    });
  }

  // Upload signature + registration
  if (method === 'POST' && path === '/images/upload-signature') {
    const state = requireMockAuth(config);
    const { maxFileSizeBytes, maxPixels } = getActiveLimitsFromEnv();
    const { filename, mimeType, bytes, width, height } = body || {};

    if (!ALLOWED_UPLOAD_MIME_TYPES.includes(mimeType)) {
      throw makeMockError(config, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported file format. Use JPG, PNG, or WebP.');
    }
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > maxFileSizeBytes) {
      throw makeMockError(
        config,
        413,
        'FILE_TOO_LARGE',
        `File exceeds maximum configurable limit of ${Math.round(maxFileSizeBytes / (1024 * 1024))} MB.`
      );
    }
    if (width && height && width * height > maxPixels) {
      throw makeMockError(
        config,
        413,
        'IMAGE_RESOLUTION_EXCEEDED',
        `Image resolution exceeds ${Math.round(maxPixels / 1_000_000)} MP limit.`
      );
    }

    const uuid = `mock_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const folder = `pixlume/development/users/${state.user.id}/originals`;
    const publicId = `${folder}/${uuid}`;
    const format = getTargetFormatFromFilename(mimeType, filename);

    state.pendingUploads[publicId] = {
      publicId,
      originalFilename: filename || `upload.${format}`,
      mimeType,
      format,
      bytes,
      width: Number(width) || 1200,
      height: Number(height) || 900,
    };

    return makeMockResponse(config, 200, {
      success: true,
      data: {
        uploadUrl: `mock-cloudinary://upload/${uuid}`,
        cloudName: 'mock-pixlume-cloud',
        apiKey: 'mock_cloudinary_api_key',
        timestamp: Math.floor(Date.now() / 1000),
        signature: `mock_sig_${uuid}`,
        folder,
        publicId,
        allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
        maxFileSizeBytes,
        maxPixels,
      },
    });
  }

  if (method === 'POST' && path === '/images') {
    const state = requireMockAuth(config);
    const { maxFileSizeBytes, maxPixels } = getActiveLimitsFromEnv();
    const { cloudinaryPublicId, originalFilename, previewDataUrl } = body || {};

    if (!cloudinaryPublicId || !cloudinaryPublicId.startsWith(`pixlume/development/users/${state.user.id}/originals/`)) {
      throw makeMockError(config, 403, 'INVALID_ASSET_OWNERSHIP', 'Cloudinary asset does not match user folder ownership.');
    }
    if (state.images.some((img) => img.cloudinaryPublicId === cloudinaryPublicId)) {
      throw makeMockError(config, 409, 'DUPLICATE_ASSET', 'Asset already registered.');
    }

    const pending = state.pendingUploads[cloudinaryPublicId];
    if (!pending) {
      throw makeMockError(config, 404, 'CLOUDINARY_ASSET_NOT_FOUND', 'Uploaded Cloudinary asset could not be verified.');
    }

    if (pending.bytes > maxFileSizeBytes) {
      delete state.pendingUploads[cloudinaryPublicId];
      throw makeMockError(config, 413, 'FILE_TOO_LARGE', 'Verified Cloudinary asset exceeds byte limit and was removed.');
    }
    if (pending.width * pending.height > maxPixels) {
      delete state.pendingUploads[cloudinaryPublicId];
      throw makeMockError(config, 413, 'IMAGE_RESOLUTION_EXCEEDED', 'Verified Cloudinary asset exceeds pixel limit and was removed.');
    }

    const createdUrl = previewDataUrl || state.images[state.images.length - 1]?.secureUrl;
    const newImage = {
      id: `675f10${Date.now().toString(16)}`,
      ownerId: state.user.id,
      parentImageId: null,
      assetRole: 'original',
      processingType: 'upload',
      originalFilename: originalFilename || pending.originalFilename,
      cloudinaryPublicId,
      secureUrl: createdUrl,
      thumbnailUrl: createdUrl,
      format: pending.format,
      mimeType: pending.mimeType,
      bytes: pending.bytes,
      width: pending.width,
      height: pending.height,
      hasTransparency: pending.format === 'png' || pending.format === 'webp',
      status: 'ready',
      createdAt: new Date().toISOString(),
    };

    delete state.pendingUploads[cloudinaryPublicId];
    state.images.unshift(newImage);
    state.credits.totalUploadsCount += 1;

    return makeMockResponse(config, 201, {
      success: true,
      data: { image: newImage },
    });
  }

  // Gallery list, single get, download, delete
  if (method === 'GET' && path === '/images') {
    const state = requireMockAuth(config);
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.min(50, Math.max(1, Number(query.get('limit') || 12)));
    const processingType = query.get('processingType') || 'all';
    const assetRole = query.get('assetRole') || 'all';
    const search = (query.get('search') || '').trim().toLowerCase();
    const sort = query.get('sort') || 'newest';

    let list = state.images.filter((img) => img.status === 'ready');
    if (processingType !== 'all') {
      list = list.filter((img) => img.processingType === processingType);
    }
    if (assetRole !== 'all') {
      list = list.filter((img) => img.assetRole === assetRole);
    }
    if (search) {
      list = list.filter((img) => img.originalFilename.toLowerCase().includes(search));
    }

    list = [...list].sort((a, b) => {
      if (sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === 'largest') return (b.bytes || 0) - (a.bytes || 0);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;
    const paginated = list.slice(start, start + limit);

    return makeMockResponse(config, 200, {
      success: true,
      data: { images: paginated },
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
        storageUsedBytes: computeStorageUsedBytes(state),
      },
    });
  }

  const singleImgMatch = path.match(/^\/images\/([^/]+)$/);
  if (method === 'GET' && singleImgMatch) {
    const state = requireMockAuth(config);
    const image = findOwnedImage(state, singleImgMatch[1], config);
    return makeMockResponse(config, 200, {
      success: true,
      data: { image },
    });
  }

  const downloadMatch = path.match(/^\/images\/([^/]+)\/download$/);
  if (method === 'GET' && downloadMatch) {
    const state = requireMockAuth(config);
    const image = findOwnedImage(state, downloadMatch[1], config);
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        downloadUrl: image.secureUrl,
        filename: `pixlume-${image.originalFilename}`,
        format: image.format,
        bytes: image.bytes,
      },
    });
  }

  if (method === 'DELETE' && singleImgMatch) {
    const state = requireMockAuth(config);
    const image = findOwnedImage(state, singleImgMatch[1], config);
    image.status = 'deleted';
    image.deletedAt = new Date().toISOString();
    return makeMockResponse(config, 200, {
      success: true,
      message: 'Image deleted successfully.',
      data: { deletedId: image.id },
    });
  }

  // Transformations
  if (method === 'POST' && path === '/transforms/resize') {
    const state = requireMockAuth(config);
    const source = findOwnedImage(state, body?.imageId, config);
    const width = Number(body?.width);
    const height = Number(body?.height);
    const preset = body?.preset || 'custom';
    const cropMode = body?.cropMode || 'fit';
    const maintainAspectRatio = body?.maintainAspectRatio !== false;
    const action = body?.action || 'preview';

    const validPresets = RESIZER_PRESETS.map((p) => p.id);
    const validCrops = CROP_MODES.map((c) => c.id);

    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < RESIZER_LIMITS.MIN_DIM ||
      width > RESIZER_LIMITS.MAX_DIM ||
      height < RESIZER_LIMITS.MIN_DIM ||
      height > RESIZER_LIMITS.MAX_DIM ||
      width * height > RESIZER_LIMITS.MAX_TOTAL_PIXELS
    ) {
      throw makeMockError(
        config,
        400,
        'VALIDATION_ERROR',
        'Dimensions must be between 16–8000 px with total pixels <= 25,000,000.'
      );
    }

    if (!validPresets.includes(preset) || !validCrops.includes(cropMode)) {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Invalid resize preset or crop mode.');
    }

    if (cropMode === 'scale' && maintainAspectRatio) {
      throw makeMockError(
        config,
        400,
        'VALIDATION_ERROR',
        'Scale crop mode requires Maintain Aspect Ratio to be disabled.'
      );
    }

    let processedImage = null;
    if (action === 'save') {
      processedImage = {
        ...source,
        id: `675f11${Date.now().toString(16)}`,
        parentImageId: source.id,
        assetRole: 'processed',
        processingType: 'resize',
        originalFilename: `resized-${width}x${height}-${source.originalFilename}`,
        cloudinaryPublicId: `pixlume/development/users/${state.user.id}/processed/rsz_${Date.now()}`,
        width,
        height,
        bytes: Math.max(40_000, Math.round(source.bytes * Math.min(1.2, (width * height) / Math.max(1, source.width * source.height)))),
        transformationParams: { preset, width, height, maintainAspectRatio, cropMode },
        createdAt: new Date().toISOString(),
      };
      state.images.unshift(processedImage);
      state.credits.totalEditsCount += 1;
    }

    return makeMockResponse(config, action === 'save' ? 201 : 200, {
      success: true,
      data: {
        previewUrl: source.secureUrl,
        width,
        height,
        processedImage,
      },
    });
  }

  if (method === 'POST' && path === '/transforms/compress') {
    const state = requireMockAuth(config);
    const source = findOwnedImage(state, body?.imageId, config);
    const preset = body?.preset || 'balanced';
    const quality = Number(body?.quality);
    const action = body?.action || 'preview';

    const validPresets = [...COMPRESSION_PRESETS.map((p) => p.id), 'custom'];
    if (!validPresets.includes(preset) || !Number.isInteger(quality) || quality < 1 || quality > 100) {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Compression quality must be between 1 and 100.');
    }

    const originalBytes = source.bytes;
    // Simulate authentic Cloudinary no-gain edge case when quality >= 95 on compact WebP/PNG
    const noGainCase = quality >= 95 && source.format === 'webp';
    const ratio = noGainCase ? 1.06 : Math.max(0.12, Math.min(0.95, quality / 115));
    const compressedBytes = Math.round(originalBytes * ratio);
    const reductionPercent = Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1));
    const sizeIncreased = compressedBytes >= originalBytes;

    let processedImage = null;
    if (action === 'save') {
      processedImage = {
        ...source,
        id: `675f12${Date.now().toString(16)}`,
        parentImageId: source.id,
        assetRole: 'processed',
        processingType: 'compress',
        originalFilename: `compressed-q${quality}-${source.originalFilename}`,
        cloudinaryPublicId: `pixlume/development/users/${state.user.id}/processed/cmp_${Date.now()}`,
        bytes: compressedBytes,
        transformationParams: { preset, quality },
        createdAt: new Date().toISOString(),
      };
      state.images.unshift(processedImage);
      state.credits.totalEditsCount += 1;
    }

    return makeMockResponse(config, action === 'save' ? 201 : 200, {
      success: true,
      data: {
        previewUrl: source.secureUrl,
        originalBytes,
        compressedBytes,
        reductionPercent,
        sizeIncreased,
        processedImage,
      },
    });
  }

  if (method === 'POST' && path === '/transforms/filters') {
    const state = requireMockAuth(config);
    const source = findOwnedImage(state, body?.imageId, config);
    const action = body?.action || 'preview';
    const f = { ...DEFAULT_FILTER_VALUES, ...(body?.filters || {}) };

    const valid =
      typeof f.grayscale === 'boolean' &&
      f.sepia >= 0 && f.sepia <= 100 &&
      f.brightness >= -99 && f.brightness <= 100 &&
      f.contrast >= -100 && f.contrast <= 100 &&
      f.saturation >= -100 && f.saturation <= 100 &&
      f.blur >= 0 && f.blur <= 2000 &&
      f.sharpen >= 0 && f.sharpen <= 2000 &&
      f.vignette >= 0 && f.vignette <= 100;

    if (!valid) {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'One or more filter adjustments exceed allowed bounds.');
    }

    const anyActive =
      f.grayscale ||
      f.sepia > 0 ||
      f.brightness !== 0 ||
      f.contrast !== 0 ||
      f.saturation !== 0 ||
      f.blur > 0 ||
      f.sharpen > 0 ||
      f.vignette > 0;

    if (action === 'save' && !anyActive) {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Adjust at least one filter before saving.');
    }

    let processedImage = null;
    if (action === 'save') {
      processedImage = {
        ...source,
        id: `675f13${Date.now().toString(16)}`,
        parentImageId: source.id,
        assetRole: 'processed',
        processingType: 'filter',
        originalFilename: `filtered-${source.originalFilename}`,
        cloudinaryPublicId: `pixlume/development/users/${state.user.id}/processed/flt_${Date.now()}`,
        transformationParams: { filters: f },
        createdAt: new Date().toISOString(),
      };
      state.images.unshift(processedImage);
      state.credits.totalEditsCount += 1;
    }

    return makeMockResponse(config, action === 'save' ? 201 : 200, {
      success: true,
      data: {
        previewUrl: source.secureUrl,
        appliedFilters: f,
        processedImage,
      },
    });
  }

  if (method === 'POST' && path === '/transforms/convert') {
    const state = requireMockAuth(config);
    const source = findOwnedImage(state, body?.imageId, config);
    const targetFormat = body?.targetFormat;
    const backgroundColor = body?.backgroundColor || '#FFFFFF';
    const action = body?.action || 'preview';

    const validFormats = [...CONVERT_FORMAT_OPTIONS.map((o) => o.id), 'jpeg'];
    if (!validFormats.includes(targetFormat)) {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Supported target formats are JPG, JPEG, PNG, and WebP.');
    }

    const isJpgTarget = targetFormat === 'jpg' || targetFormat === 'jpeg';
    const transparencyLost = Boolean(source.hasTransparency && isJpgTarget);
    const multiplier = targetFormat === 'webp' ? 0.42 : targetFormat === 'png' ? 1.15 : 0.65;
    const convertedBytes = Math.max(25_000, Math.round(source.bytes * multiplier));
    const baseName = source.originalFilename.replace(/\.[^.]+$/, '');

    let processedImage = null;
    if (action === 'save') {
      processedImage = {
        ...source,
        id: `675f14${Date.now().toString(16)}`,
        parentImageId: source.id,
        assetRole: 'processed',
        processingType: 'format_convert',
        originalFilename: `${baseName}.${targetFormat}`,
        cloudinaryPublicId: `pixlume/development/users/${state.user.id}/processed/cnv_${Date.now()}`,
        format: targetFormat,
        mimeType: isJpgTarget ? 'image/jpeg' : `image/${targetFormat}`,
        bytes: convertedBytes,
        hasTransparency: !isJpgTarget && source.hasTransparency,
        transformationParams: { targetFormat, backgroundColor: transparencyLost ? backgroundColor : undefined },
        createdAt: new Date().toISOString(),
      };
      state.images.unshift(processedImage);
      state.credits.totalEditsCount += 1;
    }

    return makeMockResponse(config, action === 'save' ? 201 : 200, {
      success: true,
      data: {
        previewUrl: source.secureUrl,
        targetFormat,
        originalBytes: source.bytes,
        convertedBytes,
        transparencyLost,
        processedImage,
      },
    });
  }

  // AI Background Removal
  if (method === 'POST' && path === '/ai/remove-background') {
    const state = requireMockAuth(config);
    syncMockSubscriptionAndCredits();
    const source = findOwnedImage(state, body?.imageId, config);

    if (state.credits.availableCredits < 1) {
      throw makeMockError(
        config,
        402,
        'INSUFFICIENT_CREDITS',
        'You have 0 editing credits left. Renew or upgrade to Pro to continue removing backgrounds.'
      );
    }

    // Simulated ClearBackdrop / Output Limit error modes with atomic refund audit entry
    if (state.forcedErrorScenario) {
      const mode = state.forcedErrorScenario;
      state.forcedErrorScenario = null;
      const opId = `op_fail_${Date.now()}`;
      state.transactions.unshift({
        id: `tx_refund_${Date.now()}`,
        type: 'refund_on_failure',
        operation: 'background_removal',
        amount: 0,
        balanceAfter: state.credits.availableCredits,
        description: `Auto-refunded credit (${mode}) — zero credits lost`,
        imageId: source.id,
        assetName: source.originalFilename,
        createdAt: new Date().toISOString(),
      });

      if (mode === '429') {
        throw makeMockError(
          config,
          429,
          'AI_PROVIDER_RATE_LIMIT',
          'ClearBackdrop API shared quota reached (40/hr or 80/day). Your credit has been refunded.'
        );
      }
      if (mode === '422_OUTPUT_LIMIT') {
        throw makeMockError(
          config,
          422,
          'OUTPUT_EXCEEDS_STORAGE_LIMIT',
          'Returned transparent PNG exceeded storage upload limit. Your credit has been refunded cleanly.'
        );
      }
      throw makeMockError(
        config,
        504,
        'AI_PROVIDER_TIMEOUT',
        'Background removal timed out (`' + opId + '`). Your credit has been refunded.'
      );
    }

    const opId = `op_${Date.now().toString(16)}`;
    state.credits.availableCredits -= 1;
    state.credits.usedCreditsThisPeriod += 1;
    state.credits.lifetimeCreditsUsed += 1;
    state.credits.totalBgRemovalsCount += 1;

    const cutoutUrl = state.cutoutPairings[source.secureUrl] || portraitCutoutUrl;
    const baseName = source.originalFilename.replace(/\.[^.]+$/, '');
    const processedImage = {
      id: `675f15${Date.now().toString(16)}`,
      ownerId: state.user.id,
      parentImageId: source.id,
      assetRole: 'processed',
      processingType: 'background_removal',
      originalFilename: `${baseName}-cutout.png`,
      cloudinaryPublicId: `pixlume/development/users/${state.user.id}/processed/bgr-${opId}`,
      secureUrl: cutoutUrl,
      thumbnailUrl: cutoutUrl,
      format: 'png',
      mimeType: 'image/png',
      bytes: Math.round(source.bytes * 0.72),
      width: source.width,
      height: source.height,
      hasTransparency: true,
      status: 'ready',
      createdAt: new Date().toISOString(),
    };

    state.images.unshift(processedImage);
    state.transactions.unshift({
      id: `tx_bgr_${Date.now()}`,
      type: 'debit',
      operation: 'background_removal',
      amount: -1,
      balanceAfter: state.credits.availableCredits,
      description: `AI Background Removal — ${processedImage.originalFilename}`,
      imageId: processedImage.id,
      assetName: processedImage.originalFilename,
      createdAt: new Date().toISOString(),
    });

    return makeMockResponse(config, 201, {
      success: true,
      message: 'Background removed successfully.',
      data: {
        originalImage: source,
        processedImage,
        credits: {
          deducted: 1,
          remaining: state.credits.availableCredits,
        },
        operationId: opId,
      },
    });
  }

  return null;
}
