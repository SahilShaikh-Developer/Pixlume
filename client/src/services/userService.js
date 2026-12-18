import { apiClient } from './apiClient.js';

export const userService = {
  async getProfile() {
    const res = await apiClient.get('/users/profile');
    return res.data?.data?.user;
  },

  async updateProfile(payload) {
    const res = await apiClient.patch('/users/profile', payload);
    return res.data?.data?.user;
  },

  async getDashboardSummary() {
    const res = await apiClient.get('/dashboard/summary');
    return res.data?.data;
  },
};
