import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { getTransformedRoutes } = require('@vercel/routing-utils');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '../..');

const originalApiOrigin = process.env.API_ORIGIN;

async function loadVercelConfig(apiOrigin) {
  vi.resetModules();
  if (apiOrigin === undefined) {
    delete process.env.API_ORIGIN;
  } else {
    process.env.API_ORIGIN = apiOrigin;
  }
  return import('../../vercel.ts');
}

function matchAndResolve(transformedRoutes, pathname, apiOrigin) {
  for (const route of transformedRoutes) {
    if (route.handle) continue;
    const match = new RegExp(route.src).exec(pathname);
    if (!match) continue;
    let dest = route.dest.replace(/\$(\d+)/g, (_, idx) => match[Number(idx)] ?? '');
    if (route.env?.includes('API_ORIGIN')) {
      dest = dest.replaceAll('$API_ORIGIN', apiOrigin);
    }
    return { route, dest };
  }
  return null;
}

describe('Vercel Programmatic Configuration (client/vercel.ts)', () => {
  afterEach(() => {
    vi.resetModules();
    if (originalApiOrigin === undefined) {
      delete process.env.API_ORIGIN;
    } else {
      process.env.API_ORIGIN = originalApiOrigin;
    }
  });

  it('replaces static client/vercel.json (only vercel.ts exists)', () => {
    expect(fs.existsSync(path.join(clientRoot, 'vercel.ts'))).toBe(true);
    expect(fs.existsSync(path.join(clientRoot, 'vercel.json'))).toBe(false);
  });

  it.each([
    ['unset', undefined, /API_ORIGIN must be set/i],
    ['empty string', '', /API_ORIGIN must be set/i],
    ['whitespace only', '   ', /whitespace/i],
    ['leading space', ' https://pixlume-staging-api.onrender.com', /whitespace/i],
    ['trailing space', 'https://pixlume-staging-api.onrender.com ', /whitespace/i],
    ['malformed URL', 'not-a-url', /valid absolute HTTPS origin/i],
    ['empty host', 'https://', /valid absolute HTTPS origin/i],
    ['HTTP origin', 'http://pixlume-staging-api.onrender.com', /must use HTTPS/i],
    ['FTP scheme', 'ftp://pixlume-staging-api.onrender.com', /must use HTTPS/i],
    ['user and password', 'https://user:supersecret@pixlume-staging-api.onrender.com', /credentials/i],
    ['username only', 'https://user@pixlume-staging-api.onrender.com', /credentials/i],
    ['empty userinfo @', 'https://@pixlume-staging-api.onrender.com', /credentials/i],
    ['query string', 'https://pixlume-staging-api.onrender.com?token=abc', /query strings/i],
    ['bare question mark', 'https://pixlume-staging-api.onrender.com?', /query strings/i],
    ['URL fragment', 'https://pixlume-staging-api.onrender.com#frag', /fragments/i],
    ['bare hash', 'https://pixlume-staging-api.onrender.com#', /fragments/i],
    ['trailing slash', 'https://pixlume-staging-api.onrender.com/', /path or trailing slash/i],
    ['unexpected /api path', 'https://pixlume-staging-api.onrender.com/api', /path or trailing slash/i],
    ['unexpected /api/v1 path', 'https://pixlume-staging-api.onrender.com/api/v1', /path or trailing slash/i],
    ['default :443 port', 'https://pixlume-staging-api.onrender.com:443', /canonical HTTPS origin/i],
    ['uppercase hostname', 'https://PIXLume-Staging-API.onrender.com', /canonical HTTPS origin/i],
  ])('fails safely when API_ORIGIN is %s without leaking raw value', async (_, value, pattern) => {
    let caughtError = null;
    try {
      await loadVercelConfig(value);
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(caughtError.message).toMatch(pattern);
    if (typeof value === 'string' && value.includes('supersecret')) {
      expect(caughtError.message).not.toContain('supersecret');
    }
  });

  it('produces valid ordered rewrites using deploymentEnv(API_ORIGIN) with no hardcoded backend URL', async () => {
    const stagingOrigin = 'https://pixlume-staging-api.onrender.com';
    const mod = await loadVercelConfig(stagingOrigin);

    expect(Object.keys(mod)).toEqual(['config']);
    expect(mod.config.rewrites).toEqual([
      {
        source: '/api/(.*)',
        destination: '$API_ORIGIN/api/$1',
        env: ['API_ORIGIN'],
      },
      {
        source: '/(.*)',
        destination: '/index.html',
      },
    ]);
    expect(JSON.stringify(mod.config)).not.toContain(stagingOrigin);

    const transformed = getTransformedRoutes(mod.config);
    expect(transformed.error).toBeNull();
    expect(transformed.routes[1].src).toBe('^/api(?:/(.*))$');
    expect(transformed.routes[2].src).toBe('^(?:/(.*))$');
  });

  it('resolves API paths without duplicating /api/v1 and serves SPA fallback for distinct environments', async () => {
    const environments = [
      'https://pixlume-staging-api.onrender.com',
      'https://pixlume-prod-api.example.com',
    ];

    for (const origin of environments) {
      const { config } = await loadVercelConfig(origin);
      const { routes: transformedRoutes, error } = getTransformedRoutes(config);
      expect(error).toBeNull();

      expect(matchAndResolve(transformedRoutes, '/api/v1/health', origin)?.dest).toBe(
        `${origin}/api/v1/health`
      );
      expect(matchAndResolve(transformedRoutes, '/api/v1/auth/csrf', origin)?.dest).toBe(
        `${origin}/api/v1/auth/csrf`
      );
      expect(matchAndResolve(transformedRoutes, '/api/v1/images/img_123', origin)?.dest).toBe(
        `${origin}/api/v1/images/img_123`
      );
      expect(matchAndResolve(transformedRoutes, '/api/', origin)?.dest).toBe(`${origin}/api/`);

      for (const spaPath of ['/', '/login', '/pricing', '/dashboard', '/tools/background-remover']) {
        expect(matchAndResolve(transformedRoutes, spaPath, origin)?.dest).toBe('/index.html');
      }
    }
  });
});
