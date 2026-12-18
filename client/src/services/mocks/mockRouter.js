import { handleMockAuthRoute } from './mockAuthAdapter.js';
import { handleMockUserAndImageRoute } from './mockImageAdapter.js';
import { handleMockBillingRoute } from './mockBillingAdapter.js';
import { makeMockError, makeMockResponse } from './mockStore.js';

function parseBody(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw;
}

export async function dispatchMockRequest(config) {
  const method = (config.method || 'GET').toUpperCase();
  const rawUrl = config.url || '/';
  const [rawPath, queryStr = ''] = rawUrl.split('?');
  const path = rawPath.startsWith('/api/v1') ? rawPath.slice('/api/v1'.length) : rawPath;
  const query = new URLSearchParams(queryStr);

  // Merge Axios config.params cleanly
  if (config.params && typeof config.params === 'object') {
    Object.entries(config.params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        query.set(k, String(v));
      }
    });
  }

  const body = parseBody(config.data);

  // Brief realistic async tick so React loading states & spinners render smoothly
  await new Promise((resolve) => setTimeout(resolve, config.mockDelayMs ?? 35));

  if (config.signal?.aborted) {
    const abortErr = new Error('canceled');
    abortErr.code = 'ERR_CANCELED';
    throw abortErr;
  }

  if (method === 'GET' && path === '/health') {
    return makeMockResponse(config, 200, {
      success: true,
      data: { status: 'ok', database: 'connected', uptimeSeconds: 420 },
    });
  }

  const authRes = handleMockAuthRoute(method, path, config, body);
  if (authRes) return authRes;

  const imgRes = handleMockUserAndImageRoute(method, path, query, config, body);
  if (imgRes) return imgRes;

  const billingRes = handleMockBillingRoute(method, path, query, config, body);
  if (billingRes) return billingRes;

  throw makeMockError(config, 404, 'ROUTE_NOT_FOUND', `Mock route not implemented: ${method} ${path}`);
}
