/**
 * Parse and validate Vite frontend environment configuration.
 * Fails closed when production builds or runtime try to enable mock adapters
 * or omit the live API base URL.
 */
export function parseAndValidateEnv(
  rawEnv = import.meta.env,
  runtimeFlags = {
    isProd: Boolean(import.meta.env?.PROD),
    isDev: Boolean(import.meta.env?.DEV),
  }
) {
  const isProdBuild = Boolean(runtimeFlags?.isProd);
  const appEnv = rawEnv.VITE_APP_ENV || (isProdBuild ? 'production' : 'development');
  const isDeployedEnv = isProdBuild || appEnv === 'staging' || appEnv === 'production';
  const isProd = appEnv === 'production';
  const useMockApi = rawEnv.VITE_USE_MOCK_API === 'true';
  const apiBaseUrl = typeof rawEnv.VITE_API_BASE_URL === 'string' ? rawEnv.VITE_API_BASE_URL.trim() : '';
  const appName = (typeof rawEnv.VITE_APP_NAME === 'string' && rawEnv.VITE_APP_NAME.trim()) || 'Pixlume';
  const googleClientId = typeof rawEnv.VITE_GOOGLE_CLIENT_ID === 'string' ? rawEnv.VITE_GOOGLE_CLIENT_ID.trim() : '';
  const razorpayKeyId = typeof rawEnv.VITE_RAZORPAY_KEY_ID === 'string' ? rawEnv.VITE_RAZORPAY_KEY_ID.trim() : '';

  if (isDeployedEnv && useMockApi) {
    throw new Error(
      'CONFIGURATION_ERROR: VITE_USE_MOCK_API=true is strictly forbidden in production and staging builds.'
    );
  }

  if (isDeployedEnv && !apiBaseUrl) {
    throw new Error(
      'CONFIGURATION_ERROR: VITE_API_BASE_URL must be configured in production mode.'
    );
  }

  if (isProd && razorpayKeyId.startsWith('rzp_test_')) {
    throw new Error(
      'CONFIGURATION_ERROR: Razorpay test keys (rzp_test_*) are prohibited in production builds.'
    );
  }

  const parsedSizeMb = Number(rawEnv.VITE_MAX_UPLOAD_SIZE_MB ?? 10);
  const parsedMegapixels = Number(rawEnv.VITE_MAX_UPLOAD_MEGAPIXELS ?? 25);

  if (!Number.isFinite(parsedSizeMb) || parsedSizeMb <= 0) {
    throw new Error('CONFIGURATION_ERROR: VITE_MAX_UPLOAD_SIZE_MB must be a positive number.');
  }

  if (!Number.isFinite(parsedMegapixels) || parsedMegapixels <= 0) {
    throw new Error('CONFIGURATION_ERROR: VITE_MAX_UPLOAD_MEGAPIXELS must be a positive number.');
  }

  return Object.freeze({
    appName,
    appEnv,
    isProd,
    isDev: Boolean(runtimeFlags?.isDev && !isDeployedEnv),
    apiBaseUrl: apiBaseUrl || '/api/v1',
    useMockApi: Boolean(!isDeployedEnv && useMockApi),
    maxUploadSizeMb: parsedSizeMb,
    maxUploadSizeBytes: parsedSizeMb * 1024 * 1024,
    maxUploadMegapixels: parsedMegapixels,
    maxUploadPixels: parsedMegapixels * 1_000_000,
    googleClientId,
    razorpayKeyId,
  });
}

let runtimeConfig = null;
let runtimeError = null;

try {
  runtimeConfig = parseAndValidateEnv();
} catch (error) {
  runtimeError = error instanceof Error ? error : new Error(String(error));
  runtimeConfig = Object.freeze({
    appName: 'Pixlume',
    appEnv: 'production',
    isProd: true,
    isDev: false,
    apiBaseUrl: '',
    useMockApi: false,
    maxUploadSizeMb: 10,
    maxUploadSizeBytes: 10 * 1024 * 1024,
    maxUploadMegapixels: 25,
    maxUploadPixels: 25_000_000,
    googleClientId: '',
    razorpayKeyId: '',
  });
}

export const envConfig = runtimeConfig;
export const envConfigError = runtimeError;
