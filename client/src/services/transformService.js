import { apiClient } from './apiClient.js';

export const transformService = {
  async resize(payload, { signal } = {}) {
    const res = await apiClient.post('/transforms/resize', payload, {
      signal,
      timeout: payload?.action === 'save' ? 60000 : 30000,
    });
    return res.data?.data;
  },

  async compress(payload, { signal } = {}) {
    const res = await apiClient.post('/transforms/compress', payload, {
      signal,
      timeout: payload?.action === 'save' ? 60000 : 30000,
    });
    return res.data?.data;
  },

  async filters(payload, { signal } = {}) {
    const res = await apiClient.post('/transforms/filters', payload, {
      signal,
      timeout: payload?.action === 'save' ? 60000 : 30000,
    });
    return res.data?.data;
  },

  async convert(payload, { signal } = {}) {
    const res = await apiClient.post('/transforms/convert', payload, {
      signal,
      timeout: payload?.action === 'save' ? 60000 : 30000,
    });
    return res.data?.data;
  },
};
