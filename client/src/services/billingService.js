import { apiClient } from './apiClient.js';

export const billingService = {
  async getPlans() {
    const res = await apiClient.get('/subscriptions/plans', { skipAuth: true });
    return res.data?.data;
  },

  async getCurrentSubscription() {
    const res = await apiClient.get('/subscriptions/current');
    return res.data?.data?.subscription;
  },

  async getCurrentBillingState() {
    const res = await apiClient.get('/subscriptions/current');
    return {
      subscription: res.data?.data?.subscription || null,
      checkout: res.data?.data?.checkout || null,
    };
  },

  async createProOrder() {
    const res = await apiClient.post('/payments/orders', { planCode: 'pro' });
    return res.data?.data;
  },

  async verifyPayment({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    const res = await apiClient.post('/payments/verify', {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    return res.data?.data;
  },

  async getPaymentHistory(params = {}) {
    const res = await apiClient.get('/payments/history', { params });
    return {
      payments: res.data?.data?.payments || [],
      meta: res.data?.meta || { page: 1, limit: 10, totalItems: 0, totalPages: 1 },
    };
  },

  async getCreditBalance() {
    const res = await apiClient.get('/credits/balance');
    return res.data?.data;
  },

  async getCreditTransactions(params = {}) {
    const res = await apiClient.get('/credits/transactions', { params });
    return {
      transactions: res.data?.data?.transactions || [],
      meta: res.data?.meta || { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
    };
  },
};
