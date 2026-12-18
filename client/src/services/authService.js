import { apiClient, clearAccessToken, getAccessToken, setAccessToken, setCsrfToken } from './apiClient.js';

const SESSION_HINT_COOKIE = 'pixlume_has_session';
let inFlightCsrfPromise = null;

export function setSessionHint(active) {
  if (typeof document === 'undefined') return;
  if (active) {
    document.cookie = `${SESSION_HINT_COOKIE}=1; path=/; max-age=${7 * 86400}; SameSite=Lax`;
  } else {
    document.cookie = `${SESSION_HINT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  }
}

export function hasSessionHint() {
  if (getAccessToken()) return true;
  if (typeof document !== 'undefined' && document.cookie) {
    return /(?:^|;\s*)pixlume_has_session=1(?:;|$)/.test(document.cookie);
  }
  return false;
}

export const authService = {
  hasSessionHint,
  setSessionHint,

  async ensureCsrf() {
    if (inFlightCsrfPromise) return inFlightCsrfPromise;
    inFlightCsrfPromise = apiClient
      .get('/auth/csrf', { skipAuth: true, skipAuthRefresh: true })
      .then((res) => {
        const csrfToken = res.data?.data?.csrfToken;
        if (csrfToken) setCsrfToken(csrfToken);
        return csrfToken;
      })
      .finally(() => {
        inFlightCsrfPromise = null;
      });
    return inFlightCsrfPromise;
  },

  async loginWithGoogle(code, redirectUri) {
    await authService.ensureCsrf();
    const res = await apiClient.post('/auth/google', { code, redirectUri }, { skipAuth: true });
    const payload = res.data?.data;
    if (payload?.accessToken) {
      setAccessToken(payload.accessToken);
      setSessionHint(true);
      apiClient.refreshCoordinator?.notifyTokenIssued(payload.accessToken);
    }
    return payload;
  },

  async refreshSession() {
    const token = await apiClient.refreshCoordinator.coordinateRefresh(null);
    if (token) {
      setAccessToken(token);
      setSessionHint(true);
    }
    return token;
  },

  async getMe() {
    const res = await apiClient.get('/auth/me');
    return res.data?.data;
  },

  async logout({ allDevices = false } = {}) {
    try {
      await apiClient.post('/auth/logout', { allDevices }, { skipAuthRefresh: true });
    } finally {
      clearAccessToken();
      setSessionHint(false);
      apiClient.refreshCoordinator?.broadcastLogout('USER_LOGOUT');
    }
  },
};
