/**
 * Safe multi-tab token refresh coordinator (Section 3.5).
 * Coordinates token refresh across simultaneous 401 responses and browser tabs
 * using Web Locks + BroadcastChannel without ever writing JWTs to storage.
 */
const AUTH_CHANNEL_NAME = 'pixlume_auth';
const LOCK_NAME = 'pixlume_auth_refresh';
const FALLBACK_LOCK_KEY = 'pixlume_auth_refresh_lock_ts';
const RECENT_REFRESH_GRACE_MS = 2500;

export function createTokenRefreshCoordinator({
  getToken,
  setToken,
  clearAuth,
  performRefresh,
  onBroadcastEvent,
  channelFactory,
  locksApi,
} = {}) {
  let lastRefreshAt = 0;
  let inFlightPromise = null;

  const ChannelCtor =
    channelFactory || (typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null);
  const channel = ChannelCtor ? new ChannelCtor(AUTH_CHANNEL_NAME) : null;

  if (channel) {
    channel.onmessage = (event) => {
      const payload = event?.data;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'TOKEN_REFRESHED' && payload.accessToken) {
        lastRefreshAt = payload.issuedAt || Date.now();
        setToken?.(payload.accessToken);
        onBroadcastEvent?.(payload);
      } else if (payload.type === 'LOGGED_OUT') {
        lastRefreshAt = 0;
        clearAuth?.();
        onBroadcastEvent?.(payload);
      }
    };
  }

  async function runWithExclusiveLock(task) {
    const navigatorLocks =
      locksApi !== undefined
        ? locksApi
        : typeof navigator !== 'undefined' && navigator.locks
          ? navigator.locks
          : null;

    if (navigatorLocks && typeof navigatorLocks.request === 'function') {
      return navigatorLocks.request(LOCK_NAME, task);
    }

    // Fallback cooperative mutex timestamp (stores lock timestamp only, NEVER tokens)
    const now = Date.now();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const existing = Number(window.localStorage.getItem(FALLBACK_LOCK_KEY) || 0);
        if (existing && now - existing < RECENT_REFRESH_GRACE_MS) {
          await new Promise((r) => setTimeout(r, 60));
        }
        window.localStorage.setItem(FALLBACK_LOCK_KEY, String(Date.now()));
      }
      return await task();
    } finally {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(FALLBACK_LOCK_KEY);
      }
    }
  }

  async function coordinateRefresh(failedAccessToken = null) {
    if (inFlightPromise) {
      return inFlightPromise;
    }

    inFlightPromise = runWithExclusiveLock(async () => {
      const currentToken = getToken?.();
      const justRefreshed = Date.now() - lastRefreshAt < RECENT_REFRESH_GRACE_MS;

      // Another tab already rotated the token milliseconds earlier
      if (currentToken && currentToken !== failedAccessToken && justRefreshed) {
        return currentToken;
      }

      try {
        const nextToken = await performRefresh();
        if (!nextToken) {
          throw new Error('Refresh returned no access token');
        }
        lastRefreshAt = Date.now();
        setToken?.(nextToken);
        channel?.postMessage({
          type: 'TOKEN_REFRESHED',
          accessToken: nextToken,
          issuedAt: lastRefreshAt,
        });
        return nextToken;
      } catch (err) {
        clearAuth?.();
        channel?.postMessage({ type: 'LOGGED_OUT', reason: 'REFRESH_FAILED' });
        throw err;
      }
    }).finally(() => {
      inFlightPromise = null;
    });

    return inFlightPromise;
  }

  function broadcastLogout(reason = 'USER_LOGOUT') {
    lastRefreshAt = 0;
    clearAuth?.();
    channel?.postMessage({ type: 'LOGGED_OUT', reason });
  }

  function notifyTokenIssued(accessToken) {
    if (!accessToken) return;
    lastRefreshAt = Date.now();
    setToken?.(accessToken);
    channel?.postMessage({
      type: 'TOKEN_REFRESHED',
      accessToken,
      issuedAt: lastRefreshAt,
    });
  }

  function destroy() {
    if (channel && typeof channel.close === 'function') {
      channel.close();
    }
  }

  return {
    coordinateRefresh,
    broadcastLogout,
    notifyTokenIssued,
    destroy,
  };
}
