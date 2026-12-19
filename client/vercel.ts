import { deploymentEnv, routes, type VercelConfig } from '@vercel/config/v1';

const API_ORIGIN_ENV = 'API_ORIGIN';

function validateApiOrigin(rawOrigin: string | undefined): string {
  if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must be set to an HTTPS origin (e.g. https://api.example.com).`
    );
  }

  if (rawOrigin !== rawOrigin.trim()) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must not contain leading or trailing whitespace.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawOrigin);
  } catch {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must be a valid absolute HTTPS origin URL.`
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must use HTTPS.`
    );
  }

  if (parsed.username || parsed.password || rawOrigin.includes('@')) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must not contain credentials.`
    );
  }

  if (parsed.search || rawOrigin.includes('?')) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must not contain query strings.`
    );
  }

  if (parsed.hash || rawOrigin.includes('#')) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must not contain URL fragments.`
    );
  }

  if (parsed.pathname !== '/' || rawOrigin.endsWith('/')) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must not contain a path or trailing slash.`
    );
  }

  if (parsed.origin !== rawOrigin) {
    throw new Error(
      `CONFIGURATION_ERROR: ${API_ORIGIN_ENV} must be a canonical HTTPS origin (e.g. https://api.example.com).`
    );
  }

  return parsed.origin;
}

// Validate the Vercel project environment variable at build time so missing or
// invalid origins fail deployment safely before routing rules are published.
validateApiOrigin(process.env[API_ORIGIN_ENV]);

export const config: VercelConfig = {
  rewrites: [
    // API proxy must precede the SPA fallback so /api/* never falls through to /index.html.
    routes.rewrite('/api/(.*)', `${deploymentEnv(API_ORIGIN_ENV)}/api/$1`),
    routes.rewrite('/(.*)', '/index.html'),
  ],
};
