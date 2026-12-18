import mongoose from 'mongoose';
import { Image } from '../models/Image.js';
import { UsageCredit } from '../models/UsageCredit.js';
import { AppError } from '../utils/errors.js';
import { sanitizeFilename } from '../utils/sanitize.js';
import { deductCreditsForOperation, syncSubscriptionAndCredits } from './creditService.js';
import { formatImageDto } from './userService.js';

const PRESET_DIMENSIONS = {
  instagram_square: { width: 1080, height: 1080 },
  instagram_portrait: { width: 1080, height: 1350 },
  instagram_story: { width: 1080, height: 1920 },
  youtube_thumbnail: { width: 1280, height: 720 },
  hd: { width: 1920, height: 1080 },
};

const COMPRESS_PRESETS = {
  high_quality: 85,
  balanced: 65,
  max_compression: 40,
};

function mapResizeCrop(cropMode) {
  switch (cropMode) {
    case 'fit':
      return [{ crop: 'limit' }];
    case 'fill':
      return [{ crop: 'fill', gravity: 'auto' }];
    case 'scale':
      return [{ crop: 'scale' }];
    case 'pad':
      return [{ crop: 'pad', background: 'black' }];
    default:
      return [{ crop: 'limit' }];
  }
}

export function createTransformService({ env, cloudinaryService, fetchImpl = fetch } = {}) {
  async function findOwnedImage(userId, imageId) {
    const img = await Image.findOne({ _id: imageId, ownerId: userId, status: 'ready' });
    if (!img) {
      throw new AppError(404, 'IMAGE_NOT_FOUND', 'Source image not found.');
    }
    return img;
  }

  async function measureRemoteBytes(url, fallbackBytes) {
    try {
      const headRes = await fetchImpl(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
      const contentLen = Number(headRes.headers?.get?.('content-length') || 0);
      if (Number.isFinite(contentLen) && contentLen > 0) {
        return contentLen;
      }
      const getRes = await fetchImpl(url, { method: 'GET', signal: AbortSignal.timeout(8000) });
      const buf = Buffer.from(await getRes.arrayBuffer());
      return buf.byteLength > 0 ? buf.byteLength : fallbackBytes;
    } catch {
      return fallbackBytes;
    }
  }

  async function persistMaterializedTransform({ userId, sourceImage, processingType, originalFilename, materialized, transformationParams }) {
    const session = await mongoose.startSession();
    let savedDoc;
    try {
      await session.withTransaction(async () => {
        if (env.CREDIT_COST_TRANSFORM > 0) {
          await syncSubscriptionAndCredits(userId, env, session);
          await deductCreditsForOperation(
            {
              userId,
              cost: env.CREDIT_COST_TRANSFORM,
              operation: processingType,
              operationDocId: new mongoose.Types.ObjectId(),
              imageId: sourceImage._id,
              description: `${processingType} transformation`,
            },
            session
          );
        }

        const [doc] = await Image.create(
          [
            {
              ownerId: userId,
              parentImageId: sourceImage._id,
              assetRole: 'processed',
              processingType,
              originalFilename: sanitizeFilename(originalFilename),
              cloudinaryPublicId: materialized.cloudinaryPublicId,
              secureUrl: materialized.secureUrl,
              thumbnailUrl: materialized.thumbnailUrl,
              format: materialized.format,
              mimeType: materialized.mimeType,
              bytes: materialized.bytes,
              width: materialized.width,
              height: materialized.height,
              hasTransparency: materialized.hasTransparency,
              transformationParams,
              status: 'ready',
            },
          ],
          { session }
        );

        await UsageCredit.updateOne(
          { userId },
          { $inc: { totalEditsCount: 1 } },
          { session }
        );
        savedDoc = doc;
      });
    } finally {
      await session.endSession();
    }

    return formatImageDto(savedDoc);
  }

  async function resize(userId, params) {
    const source = await findOwnedImage(userId, params.imageId);
    const presetDims = PRESET_DIMENSIONS[params.preset];
    const width = presetDims ? presetDims.width : params.width;
    const height = presetDims ? presetDims.height : params.height;

    if (width * height > 25_000_000) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Target resolution cannot exceed 25,000,000 pixels.');
    }
    if (params.cropMode === 'scale' && params.maintainAspectRatio !== false) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Scale crop mode requires maintainAspectRatio to be false.');
    }

    const baseCrop = mapResizeCrop(params.cropMode);
    const transformation = [{ ...baseCrop[0], width, height }];
    const previewUrl = cloudinaryService.buildTransformationUrl(source.cloudinaryPublicId, {
      transformation,
      format: source.format,
    });

    if (params.action === 'preview') {
      return { previewUrl, width, height, processedImage: null };
    }

    const materialized = await cloudinaryService.materializeTransformation({
      userId,
      transformedUrl: previewUrl,
      targetFormat: source.format,
      prefix: 'rsz',
    });

    const processedImage = await persistMaterializedTransform({
      userId,
      sourceImage: source,
      processingType: 'resize',
      originalFilename: `resized-${width}x${height}-${source.originalFilename}`,
      materialized,
      transformationParams: {
        preset: params.preset,
        width,
        height,
        maintainAspectRatio: params.maintainAspectRatio,
        cropMode: params.cropMode,
      },
    });

    return { previewUrl: processedImage.secureUrl, width, height, processedImage };
  }

  async function compress(userId, params) {
    const source = await findOwnedImage(userId, params.imageId);
    const quality = COMPRESS_PRESETS[params.preset] || params.quality;
    const previewUrl = cloudinaryService.buildTransformationUrl(source.cloudinaryPublicId, {
      transformation: [{ quality }],
      format: source.format,
    });

    if (params.action === 'preview') {
      const measuredBytes = await measureRemoteBytes(previewUrl, Math.round(source.bytes * (quality / 110)));
      const sizeIncreased = measuredBytes >= source.bytes;
      const reductionPercent = Number((((source.bytes - measuredBytes) / source.bytes) * 100).toFixed(1));
      return {
        previewUrl,
        originalBytes: source.bytes,
        compressedBytes: measuredBytes,
        reductionPercent,
        sizeIncreased,
        processedImage: null,
      };
    }

    const materialized = await cloudinaryService.materializeTransformation({
      userId,
      transformedUrl: previewUrl,
      targetFormat: source.format,
      prefix: 'cmp',
    });

    const compressedBytes = materialized.bytes;
    const sizeIncreased = compressedBytes >= source.bytes;
    const reductionPercent = Number((((source.bytes - compressedBytes) / source.bytes) * 100).toFixed(1));

    const processedImage = await persistMaterializedTransform({
      userId,
      sourceImage: source,
      processingType: 'compress',
      originalFilename: `compressed-q${quality}-${source.originalFilename}`,
      materialized,
      transformationParams: {
        preset: params.preset,
        quality,
        originalBytes: source.bytes,
        reductionPercent,
      },
    });

    return {
      previewUrl: processedImage.secureUrl,
      originalBytes: source.bytes,
      compressedBytes,
      reductionPercent,
      sizeIncreased,
      processedImage,
    };
  }

  async function filters(userId, params) {
    const source = await findOwnedImage(userId, params.imageId);
    const f = params.filters;
    const effects = [];

    if (f.grayscale) effects.push({ effect: 'grayscale' });
    if (f.sepia > 0) effects.push({ effect: `sepia:${f.sepia}` });
    if (f.brightness !== 0) effects.push({ effect: `brightness:${f.brightness}` });
    if (f.contrast !== 0) effects.push({ effect: `contrast:${f.contrast}` });
    if (f.saturation !== 0) effects.push({ effect: `saturation:${f.saturation}` });
    if (f.blur > 0) effects.push({ effect: `blur:${f.blur}` });
    if (f.sharpen > 0) effects.push({ effect: `sharpen:${f.sharpen}` });
    if (f.vignette > 0) effects.push({ effect: `vignette:${f.vignette}` });

    if (params.action === 'save' && effects.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enable at least one filter before saving.');
    }

    const previewUrl = cloudinaryService.buildTransformationUrl(source.cloudinaryPublicId, {
      transformation: effects,
      format: source.format,
    });

    if (params.action === 'preview') {
      return { previewUrl, appliedFilters: f, processedImage: null };
    }

    const materialized = await cloudinaryService.materializeTransformation({
      userId,
      transformedUrl: previewUrl,
      targetFormat: source.format,
      prefix: 'flt',
    });

    const processedImage = await persistMaterializedTransform({
      userId,
      sourceImage: source,
      processingType: 'filter',
      originalFilename: `filtered-${source.originalFilename}`,
      materialized,
      transformationParams: { filters: f },
    });

    return {
      previewUrl: processedImage.secureUrl,
      appliedFilters: f,
      processedImage,
    };
  }

  async function convert(userId, params) {
    const source = await findOwnedImage(userId, params.imageId);
    const targetFormat = params.targetFormat.toLowerCase();
    const isJpg = targetFormat === 'jpg' || targetFormat === 'jpeg';
    const transparencyLost = Boolean(source.hasTransparency && isJpg);
    const bgHex = params.backgroundColor || '#FFFFFF';

    const transformation = [];
    if (transparencyLost) {
      transformation.push({ background: `rgb:${bgHex.replace('#', '').toLowerCase()}` });
    }
    transformation.push({ fetch_format: targetFormat === 'jpeg' ? 'jpg' : targetFormat });

    const previewUrl = cloudinaryService.buildTransformationUrl(source.cloudinaryPublicId, {
      transformation,
      format: targetFormat === 'jpeg' ? 'jpg' : targetFormat,
    });

    if (params.action === 'preview') {
      const convertedBytes = await measureRemoteBytes(previewUrl, Math.max(1024, Math.round(source.bytes * 0.6)));
      return {
        previewUrl,
        targetFormat,
        originalBytes: source.bytes,
        convertedBytes,
        transparencyLost,
        processedImage: null,
      };
    }

    const normalizedFmt = targetFormat === 'jpeg' ? 'jpg' : targetFormat;
    const materialized = await cloudinaryService.materializeTransformation({
      userId,
      transformedUrl: previewUrl,
      targetFormat: normalizedFmt,
      prefix: 'cnv',
    });

    const baseName = source.originalFilename.replace(/\.[^.]+$/, '');
    const processedImage = await persistMaterializedTransform({
      userId,
      sourceImage: source,
      processingType: 'format_convert',
      originalFilename: `${baseName}.${targetFormat}`,
      materialized: {
        ...materialized,
        hasTransparency: !isJpg && source.hasTransparency,
      },
      transformationParams: {
        targetFormat,
        ...(transparencyLost ? { backgroundColor: bgHex } : {}),
      },
    });

    return {
      previewUrl: processedImage.secureUrl,
      targetFormat,
      originalBytes: source.bytes,
      convertedBytes: processedImage.bytes,
      transparencyLost,
      processedImage,
    };
  }

  return { resize, compress, filters, convert };
}
