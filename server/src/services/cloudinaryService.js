import crypto from 'node:crypto';
import { createCloudinaryClient } from '../config/cloudinary.js';
import { AppError } from '../utils/errors.js';
import { sanitizeFilename } from '../utils/sanitize.js';

const ALLOWED_FORMATS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function createCloudinaryService({ env, cloudinary = null } = {}) {
  const sdk = cloudinary || createCloudinaryClient(env);

  function buildUserFolder(userId, bucket = 'originals') {
    return `${env.CLOUDINARY_BASE_FOLDER}/users/${userId}/${bucket}`;
  }

  function buildThumbnailUrl(publicId, format = 'auto') {
    return sdk.url(publicId, {
      secure: true,
      transformation: [{ width: 400, crop: 'limit', quality: 'auto', fetch_format: format === 'png' ? 'auto' : 'auto' }],
    });
  }

  function buildDownloadUrl(publicId, format, filename) {
    const cleanBase = sanitizeFilename(filename).replace(/\.[^.]+$/, '');
    return sdk.url(publicId, {
      secure: true,
      format,
      flags: `attachment:${cleanBase}`,
    });
  }

  function buildInternalAiInputUrl(publicId) {
    const maxSide = env.CLEARBACKDROP_MAX_LONGEST_SIDE;
    const transformation =
      maxSide && maxSide > 0
        ? [{ width: maxSide, height: maxSide, crop: 'limit', quality: 'auto:good' }]
        : [];
    return sdk.url(publicId, {
      secure: true,
      ...(transformation.length > 0 ? { transformation } : {}),
    });
  }

  function createSignedUploadParams({ userId, filename, mimeType, bytes, width, height }) {
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported file format. Use JPG, PNG, or WebP.');
    }
    if (!Number.isInteger(bytes) || bytes <= 0 || bytes > env.maxUploadSizeBytes) {
      throw new AppError(
        413,
        'FILE_TOO_LARGE',
        `File exceeds maximum configured size of ${env.MAX_UPLOAD_SIZE_MB} MB.`
      );
    }
    if (width && height && width * height > env.maxUploadPixels) {
      throw new AppError(
        413,
        'IMAGE_RESOLUTION_EXCEEDED',
        `Image resolution exceeds maximum configured ${env.MAX_UPLOAD_MEGAPIXELS} MP limit.`
      );
    }

    const folder = buildUserFolder(userId, 'originals');
    const shortId = crypto.randomUUID();
    const publicId = `${folder}/${shortId}`;
    const timestamp = Math.floor(Date.now() / 1000);

    const paramsToSign = {
      folder,
      public_id: shortId,
      timestamp,
    };

    const signature = sdk.utils.api_sign_request(paramsToSign, env.CLOUDINARY_API_SECRET);

    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      timestamp,
      signature,
      folder,
      publicId,
      allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
      maxFileSizeBytes: env.maxUploadSizeBytes,
      maxPixels: env.maxUploadPixels,
      hintedFilename: sanitizeFilename(filename),
    };
  }

  async function destroyAsset(publicId) {
    try {
      const res = await sdk.uploader.destroy(publicId, { invalidate: true, resource_type: 'image' });
      if (res?.result && res.result !== 'ok' && res.result !== 'not found') {
        throw new Error(`Unexpected Cloudinary destroy status: ${res.result}`);
      }
      return res || { result: 'ok' };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(502, 'CLOUDINARY_DELETE_FAILED', 'Failed to delete asset from Cloudinary.');
    }
  }

  async function fetchAssetResourceIfExists(publicId) {
    try {
      const resource = await sdk.api.resource(publicId, { resource_type: 'image' });
      return resource || null;
    } catch (err) {
      if (err?.http_code === 404 || err?.error?.http_code === 404) {
        return null;
      }
      throw new AppError(502, 'CLOUDINARY_ERROR', 'Failed to inspect Cloudinary asset.');
    }
  }

  /**
   * Authoritative upload verification via Cloudinary Resource API (`cloudinary.api.resource`).
   * Ignores client-supplied width, height, and byte size.
   * Immediately destroys invalid Cloudinary assets before any MongoDB Image registration.
   */
  async function verifyAndInspectUploadedAsset({ userId, cloudinaryPublicId }) {
    const expectedPrefix = `${buildUserFolder(userId, 'originals')}/`;
    const suffix =
      typeof cloudinaryPublicId === 'string' && cloudinaryPublicId.startsWith(expectedPrefix)
        ? cloudinaryPublicId.slice(expectedPrefix.length)
        : '';
    if (!suffix || !/^[A-Za-z0-9_-]{1,128}$/.test(suffix)) {
      throw new AppError(
        403,
        'INVALID_ASSET_OWNERSHIP',
        'Cloudinary asset public ID does not belong to the authenticated user upload folder.'
      );
    }

    const resource = await fetchAssetResourceIfExists(cloudinaryPublicId);
    if (!resource) {
      throw new AppError(404, 'CLOUDINARY_ASSET_NOT_FOUND', 'Uploaded image was not found in Cloudinary.');
    }

    const format = String(resource.format || '').toLowerCase();
    const bytes = Number(resource.bytes || 0);
    const width = Number(resource.width || 0);
    const height = Number(resource.height || 0);

    if (!ALLOWED_FORMATS.has(format)) {
      await destroyAsset(cloudinaryPublicId);
      throw new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        `Verified asset format "${format || 'unknown'}" is unsupported and was destroyed.`
      );
    }

    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > env.maxUploadSizeBytes) {
      await destroyAsset(cloudinaryPublicId);
      throw new AppError(
        413,
        'FILE_TOO_LARGE',
        `Verified file size (${bytes} bytes) exceeds ${env.MAX_UPLOAD_SIZE_MB} MB limit and was destroyed.`
      );
    }

    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width * height > env.maxUploadPixels) {
      await destroyAsset(cloudinaryPublicId);
      throw new AppError(
        413,
        'IMAGE_RESOLUTION_EXCEEDED',
        `Verified dimensions (${width}x${height}) exceed ${env.MAX_UPLOAD_MEGAPIXELS} MP limit and asset was destroyed.`
      );
    }

    const mimeType = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';

    return {
      cloudinaryPublicId: resource.public_id || cloudinaryPublicId,
      secureUrl: resource.secure_url,
      thumbnailUrl: buildThumbnailUrl(resource.public_id || cloudinaryPublicId, format),
      format,
      mimeType,
      bytes,
      width,
      height,
      hasTransparency: Boolean(resource.has_alpha || format === 'png' || format === 'webp'),
    };
  }

  function buildTransformationUrl(sourcePublicId, { transformation = [], format } = {}) {
    return sdk.url(sourcePublicId, {
      secure: true,
      transformation,
      ...(format ? { format } : {}),
    });
  }

  async function uploadBufferToCloudinary({ buffer, publicId, format = 'png' }) {
    const parts = publicId.split('/');
    const shortId = parts.pop();
    const folder = parts.join('/');

    return new Promise((resolve, reject) => {
      const uploadStream = sdk.uploader.upload_stream(
        {
          folder,
          public_id: shortId,
          overwrite: true,
          resource_type: 'image',
          format,
        },
        (err, result) => {
          if (err) {
            return reject(new AppError(502, 'CLOUDINARY_ERROR', 'Failed uploading processed asset to Cloudinary.'));
          }
          return resolve(result);
        }
      );
      uploadStream.end(buffer);
    });
  }

  async function materializeTransformation({ userId, transformedUrl, targetFormat, prefix = 'trn' }) {
    const folder = buildUserFolder(userId, 'processed');
    const shortId = `${prefix}_${crypto.randomUUID()}`;

    try {
      const result = await sdk.uploader.upload(transformedUrl, {
        folder,
        public_id: shortId,
        overwrite: true,
        resource_type: 'image',
        ...(targetFormat ? { format: targetFormat } : {}),
      });
      const format = String(result.format || targetFormat || 'png').toLowerCase();
      return {
        cloudinaryPublicId: result.public_id,
        secureUrl: result.secure_url,
        thumbnailUrl: buildThumbnailUrl(result.public_id, format),
        format,
        mimeType: MIME_TO_EXT[format] ? `image/${format}` : format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg',
        bytes: Number(result.bytes),
        width: Number(result.width),
        height: Number(result.height),
        hasTransparency: Boolean(result.has_alpha || format === 'png' || format === 'webp'),
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(502, 'CLOUDINARY_ERROR', 'Failed saving transformed image to Cloudinary.');
    }
  }

  return {
    buildUserFolder,
    buildThumbnailUrl,
    buildDownloadUrl,
    buildInternalAiInputUrl,
    buildTransformationUrl,
    createSignedUploadParams,
    verifyAndInspectUploadedAsset,
    fetchAssetResourceIfExists,
    destroyAsset,
    uploadBufferToCloudinary,
    materializeTransformation,
  };
}
