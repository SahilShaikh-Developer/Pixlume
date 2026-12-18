import {
  getMockStore,
  makeMockError,
  makeMockResponse,
  syncMockSubscriptionAndCredits,
  writeMockCookieFlag,
} from './mockStore.js';

function issueMockAccessToken(state) {
  state.refreshCounter += 1;
  state.activeAccessToken = `mock.jwt.access.${state.refreshCounter}.${Date.now()}`;
  return state.activeAccessToken;
}

function getBearerToken(config) {
  const header = config.headers?.Authorization || config.headers?.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}

export function requireMockAuth(config) {
  const state = getMockStore();
  const token = getBearerToken(config);
  if (!token || !state.activeAccessToken || token !== state.activeAccessToken) {
    throw makeMockError(config, 401, 'UNAUTHORIZED', 'Authentication session expired or missing.');
  }
  return state;
}

export function handleMockAuthRoute(method, path, config, body) {
  const state = getMockStore();

  if (method === 'GET' && path === '/auth/csrf') {
    state.csrfToken = `mock_csrf_${Date.now()}`;
    return makeMockResponse(config, 200, {
      success: true,
      data: { csrfToken: state.csrfToken },
    });
  }

  if (method === 'POST' && path === '/auth/google') {
    const code = body?.code;
    if (!code || typeof code !== 'string') {
      throw makeMockError(config, 400, 'VALIDATION_ERROR', 'Google authorization code is required.');
    }
    if (code === 'invalid' || code === 'oauth_error') {
      throw makeMockError(
        config,
        401,
        'GOOGLE_AUTH_FAILED',
        'Google authorization could not be verified. Please try again.'
      );
    }
    if (code === 'suspended') {
      throw makeMockError(
        config,
        403,
        'ACCOUNT_SUSPENDED',
        'This Pixlume account has been suspended.'
      );
    }

    state.hasRefreshCookie = true;
    writeMockCookieFlag(true);
    const accessToken = issueMockAccessToken(state);
    syncMockSubscriptionAndCredits();

    return makeMockResponse(config, 200, {
      success: true,
      message: 'Authentication successful',
      data: {
        accessToken,
        expiresIn: 900,
        isNewUser: Boolean(body?.simulateNewUser),
        user: {
          id: state.user.id,
          email: state.user.email,
          displayName: state.user.displayName,
          avatarUrl: state.user.avatarUrl,
          planCode: state.subscription.planCode,
        },
      },
    });
  }

  if (method === 'POST' && path === '/auth/refresh') {
    if (!state.hasRefreshCookie) {
      throw makeMockError(config, 401, 'REFRESH_TOKEN_MISSING', 'No active refresh session.');
    }
    const accessToken = issueMockAccessToken(state);
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        accessToken,
        expiresIn: 900,
      },
    });
  }

  if (method === 'POST' && path === '/auth/logout') {
    const allDevices = Boolean(body?.allDevices);
    if (allDevices) {
      requireMockAuth(config);
    }
    state.hasRefreshCookie = false;
    state.activeAccessToken = null;
    writeMockCookieFlag(false);
    return makeMockResponse(config, 200, {
      success: true,
      message: allDevices ? 'Signed out of all devices successfully.' : 'Logged out successfully.',
    });
  }

  if (method === 'GET' && path === '/auth/me') {
    requireMockAuth(config);
    syncMockSubscriptionAndCredits();
    return makeMockResponse(config, 200, {
      success: true,
      data: {
        user: { ...state.user },
        subscription: { ...state.subscription },
        credits: { ...state.credits },
      },
    });
  }

  return null;
}
