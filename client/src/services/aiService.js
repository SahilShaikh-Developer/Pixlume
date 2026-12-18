import { apiClient } from './apiClient.js';

export const aiService = {
  async removeBackground({ imageId, idempotencyKey }) {
    const key =
      idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `bgr_${Date.now()}_${Math.random().toString(16).slice(2)}`);

    const res = await apiClient.post(
      '/ai/remove-background',
      {
        imageId,
        idempotencyKey: key,
      },
      { timeout: 90000 }
    );
    return res.data?.data;
  },
};
