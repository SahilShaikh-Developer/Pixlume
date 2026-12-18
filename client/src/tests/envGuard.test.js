import { describe, expect, it } from 'vitest';
import { parseAndValidateEnv } from '../config/env.js';
import { buildApiClient } from '../services/apiClient.js';

describe('Production Mock Fail-Safe & Environment Guard', () => {
  it('throws when VITE_USE_MOCK_API=true in production mode', () => {
    expect(() =>
      parseAndValidateEnv(
        {
          VITE_USE_MOCK_API: 'true',
          VITE_API_BASE_URL: 'https://api.pixlume.app/api/v1',
        },
        { isProd: true, isDev: false }
      )
    ).toThrow(/VITE_USE_MOCK_API=true is strictly forbidden/i);
  });

  it('throws when VITE_APP_ENV=production enables mock API even outside build flags', () => {
    expect(() =>
      parseAndValidateEnv(
        {
          VITE_APP_ENV: 'production',
          VITE_USE_MOCK_API: 'true',
          VITE_API_BASE_URL: 'https://api.pixlume.app/api/v1',
        },
        { isProd: false, isDev: true }
      )
    ).toThrow(/strictly forbidden/i);
  });

  it('throws when VITE_API_BASE_URL is missing in production', () => {
    expect(() =>
      parseAndValidateEnv(
        {
          VITE_USE_MOCK_API: 'false',
          VITE_API_BASE_URL: '',
        },
        { isProd: true, isDev: false }
      )
    ).toThrow(/VITE_API_BASE_URL/i);
  });

  it('throws if Razorpay test keys are supplied in production', () => {
    expect(() =>
      parseAndValidateEnv(
        {
          VITE_USE_MOCK_API: 'false',
          VITE_API_BASE_URL: 'https://api.pixlume.app/api/v1',
          VITE_RAZORPAY_KEY_ID: 'rzp_test_123456',
        },
        { isProd: true, isDev: false }
      )
    ).toThrow(/rzp_test_\*/i);
  });

  it('buildApiClient rejects mock config in production runtime', () => {
    expect(() =>
      buildApiClient(
        { apiBaseUrl: 'https://api.pixlume.app/api/v1', isProd: true, useMockApi: true },
        { isDev: false, isProd: true }
      )
    ).toThrow(/Mock API adapter is forbidden in production mode/i);
  });

  it('accepts compiled Staging builds with rzp_test_* while still rejecting mock API in Staging', () => {
    const stagingCfg = parseAndValidateEnv(
      {
        VITE_APP_ENV: 'staging',
        VITE_USE_MOCK_API: 'false',
        VITE_API_BASE_URL: '/api/v1',
        VITE_RAZORPAY_KEY_ID: 'rzp_test_staging_only',
        VITE_MAX_UPLOAD_SIZE_MB: '10',
        VITE_MAX_UPLOAD_MEGAPIXELS: '25',
      },
      { isProd: true, isDev: false }
    );
    expect(stagingCfg.appEnv).toBe('staging');
    expect(stagingCfg.isProd).toBe(false);
    expect(stagingCfg.useMockApi).toBe(false);
    expect(stagingCfg.razorpayKeyId).toBe('rzp_test_staging_only');

    expect(() =>
      parseAndValidateEnv(
        {
          VITE_APP_ENV: 'staging',
          VITE_USE_MOCK_API: 'true',
          VITE_API_BASE_URL: '/api/v1',
        },
        { isProd: true, isDev: false }
      )
    ).toThrow(/VITE_USE_MOCK_API=true is strictly forbidden/i);
  });

  it('accepts valid dev mock config with synchronized 10 MB / 25 MP limits', () => {
    const cfg = parseAndValidateEnv(
      {
        VITE_APP_ENV: 'development',
        VITE_USE_MOCK_API: 'true',
        VITE_API_BASE_URL: 'http://localhost:5000/api/v1',
        VITE_MAX_UPLOAD_SIZE_MB: '10',
        VITE_MAX_UPLOAD_MEGAPIXELS: '25',
      },
      { isProd: false, isDev: true }
    );
    expect(cfg.useMockApi).toBe(true);
    expect(cfg.maxUploadSizeBytes).toBe(10 * 1024 * 1024);
    expect(cfg.maxUploadPixels).toBe(25_000_000);
  });
});
