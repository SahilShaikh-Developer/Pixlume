import axios from 'axios';
import { envConfig, envConfigError } from '../config/env.js';
import { createTokenRefreshCoordinator } from './tokenRefreshCoordinator.js';

let inMemoryAccessToken = null;
let inMemoryCsrfToken = null;
let authInvalidatedHandler = null;

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function clearAccessToken() {
  inMemoryAccessToken = null;
}

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

export function setAuthInvalidatedHandler(fn) {
  authInvalidatedHandler = typeof fn === 'function' ? fn : null;
}

export function readCsrfCookie() {
  if (typeof document !== 'undefined' && document.cookie) {
    const match = document.cookie.match(/(?:^|;\s*)pixlume_csrf_token=([^;]+)/);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return inMemoryCsrfToken;
}

/**
 * Normalize backend/mock HTTP error responses into consistent Section 3.7 error objects.
 */
export function normalizeApiError(error) {
  if (error?.response) {
    const { status, data } = error.response;
    const code = data?.error?.code || 'REQUEST_FAILED';
    const message = data?.error?.message || error.message || 'An unexpected request error occurred.';
    const err = new Error(message);
    err.status = status;
    err.code = code;
    err.details = data?.error?.details;
    err.response = error.response;
    return err;
  }

  const networkErr = new Error(error?.message || 'Unable to reach Pixlume API.');
  networkErr.status = error?.status || 0;
  networkErr.code = error?.code || 'NETWORK_ERROR';
  return networkErr;
}

/**
 * Create configured Axios client. Mock adapter is resolved ONLY inside DEV + !PROD
 * so Rollup eliminates `services/mocks/` from production bundles completely.
 */
export function buildApiClient(config = envConfig, runtime = { isDev: import.meta.env.DEV, isProd: import.meta.env.PROD }) {
  if ((runtime.isProd || config.isProd) && config.useMockApi) {
    throw new Error('SECURITY_ERROR: Mock API adapter is forbidden in production mode.');
  }

  const instance = axios.create({
    baseURL: config.apiBaseUrl,
    withCredentials: true,
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (import.meta.env.DEV && !import.meta.env.PROD && config.useMockApi) {
    instance.defaults.adapter = async (reqConfig) => {
      const { dispatchMockRequest } = await import('./mocks/mockRouter.js');
      return dispatchMockRequest(reqConfig);
    };
  }

  const refreshClient = axios.create({
    baseURL: config.apiBaseUrl,
    withCredentials: true,
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (import.meta.env.DEV && !import.meta.env.PROD && config.useMockApi) {
    refreshClient.defaults.adapter = async (reqConfig) => {
      const { dispatchMockRequest } = await import('./mocks/mockRouter.js');
      return dispatchMockRequest(reqConfig);
    };
  }

  const coordinator = createTokenRefreshCoordinator({
    getToken: getAccessToken,
    setToken: setAccessToken,
    clearAuth: clearAccessToken,
    performRefresh: async () => {
      let csrf = readCsrfCookie();
      if (!csrf && !config.useMockApi) {
        try {
          const csrfRes = await refreshClient.get('/auth/csrf');
          csrf = csrfRes?.data?.data?.csrfToken || readCsrfCookie();
          if (csrf) setCsrfToken(csrf);
        } catch {
          // Proceed cleanly so auth endpoint enforces CSRF if unavailable
        }
      }
      const res = await refreshClient.post(
        '/auth/refresh',
        {},
        {
          headers: csrf ? { 'X-CSRF-Token': csrf } : {},
        }
      );
      const token = res?.data?.data?.accessToken;
      if (!token) {
        throw new Error('REFRESH_TOKEN_INVALID');
      }
      return token;
    },
    onBroadcastEvent: (evt) => {
      if (evt.type === 'LOGGED_OUT') {
        authInvalidatedHandler?.();
      }
    },
  });

  instance.interceptors.request.use(async (reqConfig) => {
    if (envConfigError) {
      return Promise.reject(envConfigError);
    }

    const token = getAccessToken();
    if (token && !reqConfig.skipAuth) {
      reqConfig.headers = reqConfig.headers || {};
      reqConfig.headers.Authorization = `Bearer ${token}`;
    }

    const method = (reqConfig.method || 'get').toUpperCase();
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      let csrf = readCsrfCookie();
      if (!csrf && !config.useMockApi && !String(reqConfig.url || '').includes('/auth/csrf')) {
        try {
          const csrfRes = await refreshClient.get('/auth/csrf');
          csrf = csrfRes?.data?.data?.csrfToken || readCsrfCookie();
          if (csrf) setCsrfToken(csrf);
        } catch {
          // Let backend enforce CSRF cleanly if priming fails
        }
      }
      if (csrf) {
        reqConfig.headers = reqConfig.headers || {};
        reqConfig.headers['X-CSRF-Token'] = csrf;
      }
    }

    return reqConfig;
  });

  instance.interceptors.response.use(
    (response) => {
      if (response?.data?.data?.csrfToken) {
        setCsrfToken(response.data.data.csrfToken);
      }
      return response;
    },
    async (error) => {
      const original = error?.config;
      const status = error?.response?.status;
      const url = original?.url || '';

      const isAuthLifecycleEndpoint =
        url.includes('/auth/refresh') || url.includes('/auth/google') || url.includes('/auth/logout');

      if (status === 401 && original && !original._retried && !isAuthLifecycleEndpoint && !original.skipAuthRefresh) {
        original._retried = true;
        try {
          const failedToken = original.headers?.Authorization?.replace(/^Bearer\s+/i, '') || null;
          const freshToken = await coordinator.coordinateRefresh(failedToken);
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${freshToken}`;
          return instance(original);
        } catch (refreshError) {
          authInvalidatedHandler?.();
          return Promise.reject(normalizeApiError(refreshError));
        }
      }

      return Promise.reject(normalizeApiError(error));
    }
  );

  instance.refreshCoordinator = coordinator;
  return instance;
}

export const apiClient = buildApiClient();
