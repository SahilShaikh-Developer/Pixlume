import { useCallback, useEffect, useRef, useState } from 'react';
import { ALLOWED_UPLOAD_EXTENSIONS, ALLOWED_UPLOAD_MIME_TYPES } from '../config/constants.js';
import { envConfig } from '../config/env.js';
import { imageService } from '../services/imageService.js';

export function defaultReadImageDimensions(file) {
  return new Promise((resolve, reject) => {
    if (typeof URL === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Image decoding is unavailable in this environment.'));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read image dimensions. File may be corrupted.'));
    };
    img.src = objectUrl;
  });
}

export function useImageUpload({ onSuccess, readDimensions = defaultReadImageDimensions } = {}) {
  const [uploadState, setUploadState] = useState({
    status: 'idle', // idle | validating | signing | uploading | registering | ready | error | canceled
    progress: 0,
    previewUrl: null,
    metadata: null,
    error: null,
  });

  const [limits, setLimits] = useState({
    maxFileSizeBytes: envConfig.maxUploadSizeBytes,
    maxPixels: envConfig.maxUploadPixels,
    maxUploadSizeMb: envConfig.maxUploadSizeMb,
    maxUploadMegapixels: envConfig.maxUploadMegapixels,
  });

  const previewUrlRef = useRef(null);
  const abortControllerRef = useRef(null);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => revokePreview, [revokePreview]);

  const resetUpload = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    revokePreview();
    setUploadState({
      status: 'idle',
      progress: 0,
      previewUrl: null,
      metadata: null,
      error: null,
    });
  }, [revokePreview]);

  const cancelUpload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setUploadState((prev) => ({
      ...prev,
      status: 'canceled',
      progress: 0,
      error: { code: 'UPLOAD_CANCELED', message: 'Upload was canceled.' },
    }));
  }, []);

  const uploadFile = useCallback(
    async (file) => {
      if (!file) return null;

      revokePreview();
      setUploadState({
        status: 'validating',
        progress: 0,
        previewUrl: null,
        metadata: null,
        error: null,
      });

      const lowerName = (file.name || '').toLowerCase();
      const hasValidExt = ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
      const hasValidMime = ALLOWED_UPLOAD_MIME_TYPES.includes(file.type);

      if (!hasValidMime || !hasValidExt) {
        const err = {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Unsupported format. Please upload JPG, JPEG, PNG, or WebP.',
        };
        setUploadState({ status: 'error', progress: 0, previewUrl: null, metadata: null, error: err });
        return null;
      }

      if (file.size <= 0 || file.size > limits.maxFileSizeBytes) {
        const err = {
          code: 'FILE_TOO_LARGE',
          message: `File exceeds the ${limits.maxUploadSizeMb} MB configurable upload limit.`,
        };
        setUploadState({ status: 'error', progress: 0, previewUrl: null, metadata: null, error: err });
        return null;
      }

      let dims;
      try {
        dims = await readDimensions(file);
      } catch (decodeErr) {
        const err = {
          code: 'INVALID_IMAGE_FILE',
          message: decodeErr.message || 'Could not decode image dimensions.',
        };
        setUploadState({ status: 'error', progress: 0, previewUrl: null, metadata: null, error: err });
        return null;
      }

      if (!dims?.width || !dims?.height || dims.width * dims.height > limits.maxPixels) {
        const err = {
          code: 'IMAGE_RESOLUTION_EXCEEDED',
          message: `Resolution (${dims?.width || 0}×${dims?.height || 0}) exceeds ${limits.maxUploadMegapixels} MP maximum limit.`,
        };
        setUploadState({ status: 'error', progress: 0, previewUrl: null, metadata: null, error: err });
        return null;
      }

      const objectUrl =
        typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : null;
      previewUrlRef.current = objectUrl;

      const meta = {
        filename: file.name,
        mimeType: file.type,
        bytes: file.size,
        width: dims.width,
        height: dims.height,
      };

      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        setUploadState({
          status: 'signing',
          progress: 5,
          previewUrl: objectUrl,
          metadata: meta,
          error: null,
        });

        const signature = await imageService.requestUploadSignature(meta);

        // Keep client preliminary cap aligned if backend reports updated configuration
        if (signature?.maxFileSizeBytes && signature?.maxPixels) {
          setLimits({
            maxFileSizeBytes: signature.maxFileSizeBytes,
            maxPixels: signature.maxPixels,
            maxUploadSizeMb: Math.round(signature.maxFileSizeBytes / (1024 * 1024)),
            maxUploadMegapixels: Math.round(signature.maxPixels / 1_000_000),
          });
        }

        if (abortController.signal.aborted) {
          throw Object.assign(new Error('Upload canceled'), { code: 'ERR_CANCELED' });
        }

        setUploadState((prev) => ({ ...prev, status: 'uploading', progress: 10 }));

        const cloudResult = await imageService.uploadToCloudinary(file, signature, {
          signal: abortController.signal,
          onProgress: (pct) => {
            setUploadState((prev) => ({ ...prev, progress: pct }));
          },
        });

        setUploadState((prev) => ({ ...prev, status: 'registering', progress: 100 }));

        const savedImage = await imageService.registerUploadedImage({
          cloudinaryPublicId: cloudResult.public_id || signature.publicId,
          originalFilename: file.name,
          previewDataUrl: cloudResult.previewDataUrl,
        });

        setUploadState({
          status: 'ready',
          progress: 100,
          previewUrl: objectUrl,
          metadata: meta,
          error: null,
        });
        abortControllerRef.current = null;
        onSuccess?.(savedImage);
        return savedImage;
      } catch (err) {
        abortControllerRef.current = null;
        if (err?.code === 'ERR_CANCELED' || err?.name === 'AbortError' || err?.name === 'CanceledError') {
          setUploadState((prev) => ({
            ...prev,
            status: 'canceled',
            progress: 0,
            error: { code: 'UPLOAD_CANCELED', message: 'Upload canceled.' },
          }));
          return null;
        }
        setUploadState((prev) => ({
          ...prev,
          status: 'error',
          error: {
            code: err?.code || 'UPLOAD_FAILED',
            message: err?.message || 'Image upload failed. Please try again.',
          },
        }));
        return null;
      }
    },
    [limits, onSuccess, readDimensions, revokePreview]
  );

  return {
    uploadState,
    limits,
    uploadFile,
    cancelUpload,
    resetUpload,
    isUploading: ['validating', 'signing', 'uploading', 'registering'].includes(uploadState.status),
  };
}
