import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { clearAccessToken, setCsrfToken } from '../services/apiClient.js';
import { setSessionHint } from '../services/authService.js';
import { resetMockStore, writeMockCookieFlag } from '../services/mocks/mockStore.js';

if (typeof URL !== 'undefined') {
  if (!URL.createObjectURL) {
    URL.createObjectURL = vi.fn(() => 'blob:mock-object-url');
  }
  if (!URL.revokeObjectURL) {
    URL.revokeObjectURL = vi.fn();
  }
}

afterEach(() => {
  cleanup();
  clearAccessToken();
  setCsrfToken(null);
  setSessionHint(false);
  writeMockCookieFlag(false);
  resetMockStore();
  vi.restoreAllMocks();
});
