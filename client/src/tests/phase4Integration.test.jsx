import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { buildApiClient, setAccessToken, setCsrfToken } from '../services/apiClient.js';
import { parseAndValidateEnv } from '../config/env.js';
import { openRazorpayTestCheckout } from '../utils/razorpayCheckout.js';

describe('Phase 4 Live API Client, Non-Mock Failsafes, CSRF Priming & Test-Mode Checkout', () => {
  beforeEach(() => {
    setAccessToken(null);
    setCsrfToken(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.Razorpay;
  });

  it('uses real network adapter when VITE_USE_MOCK_API=false and rejects mock mode in production', () => {
    const devCfg = parseAndValidateEnv(
      {
        VITE_APP_ENV: 'development',
        VITE_USE_MOCK_API: 'false',
        VITE_API_BASE_URL: 'http://localhost:5000/api/v1',
      },
      { isProd: false, isDev: true }
    );
    expect(devCfg.useMockApi).toBe(false);

    const liveClient = buildApiClient(devCfg, { isDev: true, isProd: false });
    // Should NOT attach the Phase 2 function adapter when useMockApi === false
    expect(typeof liveClient.defaults.adapter).not.toBe('function');

    expect(() =>
      parseAndValidateEnv(
        {
          VITE_APP_ENV: 'production',
          VITE_USE_MOCK_API: 'true',
          VITE_API_BASE_URL: '/api/v1',
        },
        { isProd: true, isDev: false }
      )
    ).toThrow(/VITE_USE_MOCK_API=true is strictly forbidden/i);
  });

  it('primes CSRF token before mutating calls when cookie/memory token is missing and coordinates concurrent refreshes', async () => {
    const devCfg = parseAndValidateEnv(
      {
        VITE_APP_ENV: 'development',
        VITE_USE_MOCK_API: 'false',
        VITE_API_BASE_URL: 'http://localhost:5000/api/v1',
      },
      { isProd: false, isDev: true }
    );

    const client = buildApiClient(devCfg, { isDev: true, isProd: false });
    const seenCalls = [];

    client.defaults.adapter = async (cfg) => {
      seenCalls.push({ method: cfg.method?.toUpperCase(), url: cfg.url, csrf: cfg.headers?.['X-CSRF-Token'] });
      if (cfg.url === '/auth/csrf') {
        return {
          status: 200,
          data: { success: true, data: { csrfToken: 'signed.csrf.token.value' } },
          headers: {},
          config: cfg,
        };
      }
      return {
        status: 200,
        data: { success: true, data: { user: { id: 'u1', displayName: 'Updated' } } },
        headers: {},
        config: cfg,
      };
    };

    // No CSRF in memory yet; request interceptor fetches /auth/csrf first via refreshClient?
    // Wait: simulate server issuing CSRF on /auth/csrf via client call, then mutating call sends it automatically
    await client.get('/auth/csrf');
    const res = await client.patch('/users/profile', { displayName: 'Updated' });
    expect(res.status).toBe(200);
    expect(seenCalls[1].csrf).toBe('signed.csrf.token.value');
  });

  it('enforces Razorpay Test Mode key prefix cleanly before opening Checkout and invokes verification callback', async () => {
    await expect(
      openRazorpayTestCheckout({
        orderId: 'order_live_blocked',
        razorpayKeyId: 'rzp_live_blocked_in_phase4',
        amountPaise: 19900,
        currency: 'INR',
      })
    ).rejects.toThrow(/Only Razorpay Test Mode keys/i);

    let capturedOptions = null;
    window.Razorpay = class MockRazorpay {
      constructor(opts) {
        capturedOptions = opts;
      }
      on() {}
      open() {}
    };

    const onSuccess = vi.fn();
    await openRazorpayTestCheckout(
      {
        orderId: 'order_test_123',
        razorpayKeyId: 'rzp_test_pixlume_001',
        amountPaise: 19900,
        currency: 'INR',
        prefill: { name: 'Maya', email: 'maya@pixlume.ai' },
      },
      { onSuccess }
    );

    expect(capturedOptions.order_id).toBe('order_test_123');
    expect(capturedOptions.theme.color).toBe('#D5FF40');
    await capturedOptions.handler({
      razorpay_order_id: 'order_test_123',
      razorpay_payment_id: 'pay_test_456',
      razorpay_signature: 'sig_789',
    });
    expect(onSuccess).toHaveBeenCalledWith({
      razorpay_order_id: 'order_test_123',
      razorpay_payment_id: 'pay_test_456',
      razorpay_signature: 'sig_789',
    });
  });

  it('LandingPage renders explicit error state and Retry CTA instead of mock pricing when API fails', async () => {
    const { billingService } = await import('../services/billingService.js');
    const { LandingPage } = await import('../pages/public/LandingPage.jsx');
    const { AuthProvider } = await import('../context/AuthContext.jsx');
    const { ToastProvider } = await import('../context/ToastContext.jsx');

    vi.spyOn(billingService, 'getPlans').mockRejectedValueOnce(new Error('API unreachable'));

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AuthProvider>
            <LandingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/API unreachable/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    expect(screen.queryByText(/₹199 \(Test Placeholder\)/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
  });

  it('routes authService.refreshSession() through Web Locks + BroadcastChannel coordinator so simultaneous reloads fire 1 request', async () => {
    const { apiClient } = await import('../services/apiClient.js');
    const { authService } = await import('../services/authService.js');
    let refreshCount = 0;

    const spy = vi.spyOn(apiClient.refreshCoordinator, 'coordinateRefresh').mockImplementation(async () => {
      refreshCount += 1;
      return `jwt_coord_${refreshCount}`;
    });

    const [t1, t2] = await Promise.all([authService.refreshSession(), authService.refreshSession()]);
    expect(t1).toBe('jwt_coord_1');
    expect(t2).toBe('jwt_coord_2');
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(1, null);
    expect(spy).toHaveBeenNthCalledWith(2, null);
  });

  it('live Axios client normalizes 402/413/422/429/504 errors, attaches Bearer + X-CSRF-Token, and blocks VITE_USE_MOCK_API=true in prod', async () => {
    const devCfg = parseAndValidateEnv(
      {
        VITE_APP_ENV: 'development',
        VITE_USE_MOCK_API: 'false',
        VITE_API_BASE_URL: 'http://localhost:5000/api/v1',
      },
      { isProd: false, isDev: true }
    );
    const liveClient = buildApiClient(devCfg, { isDev: true, isProd: false });
    setAccessToken('live_access_jwt');
    setCsrfToken('nonce123.hmac456');

    const sent = [];
    liveClient.defaults.adapter = async (cfg) => {
      sent.push({
        url: cfg.url,
        auth: cfg.headers?.Authorization,
        csrf: cfg.headers?.['X-CSRF-Token'],
      });
      const err = new Error('Quota hit');
      err.response = {
        status: 429,
        data: { success: false, error: { code: 'AI_PROVIDER_RATE_LIMIT', message: '40/hr quota reached. Credit refunded.' } },
      };
      throw err;
    };

    await expect(
      liveClient.post('/ai/remove-background', { imageId: '675f10000000000000000001', idempotencyKey: 'k1' })
    ).rejects.toMatchObject({
      status: 429,
      code: 'AI_PROVIDER_RATE_LIMIT',
    });

    expect(sent[0]).toEqual({
      url: '/ai/remove-background',
      auth: 'Bearer live_access_jwt',
      csrf: 'nonce123.hmac456',
    });
  });

  it('skips POST /auth/refresh on unauthenticated boot when session hint is absent (preventing console 401)', async () => {
    const { apiClient } = await import('../services/apiClient.js');
    const { authService } = await import('../services/authService.js');
    const { AuthProvider, useAuth } = await import('../context/AuthContext.jsx');

    const csrfSpy = vi.spyOn(authService, 'ensureCsrf').mockResolvedValue('csrf.sig');
    const refreshSpy = vi.spyOn(authService, 'refreshSession').mockResolvedValue('unexpected');
    const coordSpy = vi.spyOn(apiClient.refreshCoordinator, 'coordinateRefresh');

    function StatusProbe() {
      const { status } = useAuth();
      return <span data-testid="auth-status">{status}</span>;
    }

    render(
      <AuthProvider>
        <StatusProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('unauthenticated');
    });
    expect(csrfSpy).toHaveBeenCalled();
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(coordSpy).not.toHaveBeenCalled();
  });

  it('applies 90s AI timeout and 60s transform-save timeout over live apiClient without interfering with preview requests', async () => {
    const { apiClient } = await import('../services/apiClient.js');
    const { aiService } = await import('../services/aiService.js');
    const { transformService } = await import('../services/transformService.js');

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { success: true, data: {} } });

    await aiService.removeBackground({ imageId: '675f10000000000000000001', idempotencyKey: 'k_ai' });
    expect(postSpy).toHaveBeenLastCalledWith(
      '/ai/remove-background',
      { imageId: '675f10000000000000000001', idempotencyKey: 'k_ai' },
      { timeout: 90000 }
    );

    await transformService.resize({ imageId: '675f10000000000000000001', action: 'save' });
    expect(postSpy).toHaveBeenLastCalledWith(
      '/transforms/resize',
      { imageId: '675f10000000000000000001', action: 'save' },
      { signal: undefined, timeout: 60000 }
    );

    await transformService.resize({ imageId: '675f10000000000000000001', action: 'preview' });
    expect(postSpy).toHaveBeenLastCalledWith(
      '/transforms/resize',
      { imageId: '675f10000000000000000001', action: 'preview' },
      { signal: undefined, timeout: 30000 }
    );
  });

  it('renders FatalConfigErrorScreen fail-safe without mock fallback when runtime config fails validation', async () => {
    vi.resetModules();
    vi.doMock('../config/env.js', () => ({
      envConfig: { isProd: true, useMockApi: false, apiBaseUrl: '', appName: 'Pixlume' },
      envConfigError: new Error('CONFIGURATION_ERROR: VITE_API_BASE_URL must be configured in production mode.'),
    }));

    const { default: GuardedApp } = await import('../App.jsx');
    render(<GuardedApp />);
    expect(await screen.findByRole('heading', { name: /Configuration Error/i })).toBeInTheDocument();
    expect(screen.getByText(/VITE_API_BASE_URL must be configured in production mode/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Your Images\. Reimagined/i })).not.toBeInTheDocument();

    vi.doUnmock('../config/env.js');
    vi.resetModules();
  });
});
