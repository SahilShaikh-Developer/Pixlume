import axios from 'axios';
import { apiClient } from './apiClient.js';
import { envConfig } from '../config/env.js';

async function fileToDataUrl(file) {
  if (typeof FileReader === 'undefined') return '';
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export const imageService = {
  async requestUploadSignature({ filename, mimeType, bytes, width, height }) {
    const res = await apiClient.post('/images/upload-signature', {
      filename,
      mimeType,
      bytes,
      width,
      height,
    });
    return res.data?.data;
  },

  async uploadToCloudinary(file, signatureData, { onProgress, signal } = {}) {
    if (
      import.meta.env.DEV &&
      !import.meta.env.PROD &&
      envConfig.useMockApi &&
      signatureData?.uploadUrl?.startsWith('mock-cloudinary://')
    ) {
      const steps = [20, 55, 85, 100];
      for (const pct of steps) {
        if (signal?.aborted) {
          const err = new Error('Upload canceled by user.');
          err.code = 'ERR_CANCELED';
          throw err;
        }
        onProgress?.(pct);
        await new Promise((resolve) => setTimeout(resolve, 45));
      }
      const previewDataUrl = await fileToDataUrl(file);
      return {
        public_id: signatureData.publicId,
        bytes: file.size,
        previewDataUrl,
      };
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', signatureData.apiKey);
    formData.append('timestamp', String(signatureData.timestamp));
    formData.append('signature', signatureData.signature);
    formData.append('folder', signatureData.folder);
    const shortId = signatureData.publicId.split('/').pop();
    if (shortId) formData.append('public_id', shortId);

    try {
      const res = await axios.post(signatureData.uploadUrl, formData, {
        signal,
        onUploadProgress: (evt) => {
          if (evt.total) {
            onProgress?.(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
          }
        },
      });
      return res.data;
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError') {
        throw err;
      }
      const cloudMsg = err?.response?.data?.error?.message || err?.message || 'Cloudinary upload failed.';
      const wrapped = new Error(cloudMsg);
      wrapped.code = err?.response?.status === 413 ? 'FILE_TOO_LARGE' : 'CLOUDINARY_UPLOAD_FAILED';
      wrapped.status = err?.response?.status || 502;
      throw wrapped;
    }
  },

  async registerUploadedImage({ cloudinaryPublicId, originalFilename, previewDataUrl }) {
    const payload = {
      cloudinaryPublicId,
      originalFilename,
    };
    if (import.meta.env.DEV && !import.meta.env.PROD && envConfig.useMockApi && previewDataUrl) {
      payload.previewDataUrl = previewDataUrl;
    }
    const res = await apiClient.post('/images', payload);
    return res.data?.data?.image;
  },

  async getImages(params = {}) {
    const res = await apiClient.get('/images', { params });
    return {
      images: res.data?.data?.images || [],
      meta: res.data?.meta || { page: 1, limit: 12, totalItems: 0, totalPages: 1, storageUsedBytes: 0 },
    };
  },

  async getImageById(imageId) {
    const res = await apiClient.get(`/images/${imageId}`);
    return res.data?.data?.image;
  },

  async getDownloadInfo(imageId) {
    const res = await apiClient.get(`/images/${imageId}/download`);
    return res.data?.data;
  },

  async deleteImage(imageId) {
    const res = await apiClient.delete(`/images/${imageId}`);
    return res.data?.data;
  },
};
