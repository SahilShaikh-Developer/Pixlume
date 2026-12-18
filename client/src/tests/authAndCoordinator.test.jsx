import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { createTokenRefreshCoordinator } from '../services/tokenRefreshCoordinator.js';

function renderAtRoute(initialRoute) {
  return render(
    <MemoryRouter
      initialEntries={[initialRoute]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Auth Redirect Flow & Multi-Tab Refresh Coordination', () => {
  it('preserves ?redirect= on protected access and redirects directly after Google OAuth without intermediate welcome screen', async () => {
    renderAtRoute('/tools/resizer?imageId=675f10000000000000000006');

    const loginHeading = await screen.findByRole('heading', { name: /Welcome to Pixlume/i });
    expect(loginHeading).toBeInTheDocument();

    const signInBtn = screen.getByRole('button', { name: /Continue with Google/i });
    fireEvent.click(signInBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Image Resizer/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/Width \(px\)/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Go to Dashboard/i })).not.toBeInTheDocument();
  });

  it('coordinates concurrent refresh requests across calls and tabs via lock + BroadcastChannel without touching storage tokens', async () => {
    const listeners = new Set();
    class FakeChannel {
      constructor() {
        this.onmessage = null;
        listeners.add(this);
      }
      postMessage(data) {
        listeners.forEach((peer) => {
          if (peer !== this && peer.onmessage) {
            peer.onmessage({ data });
          }
        });
      }
      close() {
        listeners.delete(this);
      }
    }

    let tab1Token = 'expired-token';
    let tab2Token = 'expired-token';
    const refreshMock = vi.fn(async () => 'fresh-jwt-token-2');
    const lockApi = { request: vi.fn(async (_name, fn) => fn()) };

    const coord1 = createTokenRefreshCoordinator({
      getToken: () => tab1Token,
      setToken: (t) => {
        tab1Token = t;
      },
      clearAuth: () => {
        tab1Token = null;
      },
      performRefresh: refreshMock,
      channelFactory: FakeChannel,
      locksApi: lockApi,
    });

    const coord2 = createTokenRefreshCoordinator({
      getToken: () => tab2Token,
      setToken: (t) => {
        tab2Token = t;
      },
      clearAuth: () => {
        tab2Token = null;
      },
      performRefresh: refreshMock,
      channelFactory: FakeChannel,
      locksApi: lockApi,
    });

    const [r1, r2] = await Promise.all([
      coord1.coordinateRefresh('expired-token'),
      coord1.coordinateRefresh('expired-token'),
    ]);

    expect(r1).toBe('fresh-jwt-token-2');
    expect(r2).toBe('fresh-jwt-token-2');
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(tab2Token).toBe('fresh-jwt-token-2');

    const rTab2 = await coord2.coordinateRefresh('expired-token');
    expect(rTab2).toBe('fresh-jwt-token-2');
    expect(refreshMock).toHaveBeenCalledTimes(1);

    expect(window.localStorage.length).toBe(0);

    coord1.broadcastLogout();
    expect(tab1Token).toBeNull();
    expect(tab2Token).toBeNull();

    coord1.destroy();
    coord2.destroy();
  });

  it('prevents false REFRESH_TOKEN_REUSED under 6 concurrent 401 refresh bursts across 3 tabs and syncs logout', async () => {
    // Isolate from any asynchronous mock fallback lock triggered by prior route unmount
    window.localStorage.clear();
    window.sessionStorage.clear();

    const channels = new Set();
    class SyncChannel {
      constructor() {
        this.onmessage = null;
        channels.add(this);
      }
      postMessage(data) {
        channels.forEach((peer) => {
          if (peer !== this && peer.onmessage) peer.onmessage({ data });
        });
      }
      close() {
        channels.delete(this);
      }
    }

    // Real serialized Web Locks mutex queue across all 3 simulated tabs
    let lockChain = Promise.resolve();
    const sharedLocks = {
      request(_name, task) {
        const next = lockChain.then(() => task());
        lockChain = next.catch(() => {});
        return next;
      },
    };

    const tokens = ['expired_0', 'expired_0', 'expired_0'];
    let networkCalls = 0;
    const performRefresh = vi.fn(async () => {
      networkCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return `rotated_jwt_${networkCalls}`;
    });

    const coords = [0, 1, 2].map((idx) =>
      createTokenRefreshCoordinator({
        getToken: () => tokens[idx],
        setToken: (t) => {
          tokens[idx] = t;
        },
        clearAuth: () => {
          tokens[idx] = null;
        },
        performRefresh,
        channelFactory: SyncChannel,
        locksApi: sharedLocks,
      })
    );

    const results = await Promise.all([
      coords[0].coordinateRefresh('expired_0'),
      coords[0].coordinateRefresh('expired_0'),
      coords[1].coordinateRefresh('expired_0'),
      coords[1].coordinateRefresh('expired_0'),
      coords[2].coordinateRefresh('expired_0'),
      coords[2].coordinateRefresh('expired_0'),
    ]);

    expect(networkCalls).toBe(1);
    expect(results).toEqual(Array(6).fill('rotated_jwt_1'));
    expect(tokens).toEqual(['rotated_jwt_1', 'rotated_jwt_1', 'rotated_jwt_1']);

    coords[1].broadcastLogout();
    expect(tokens).toEqual([null, null, null]);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    coords.forEach((c) => c.destroy());
  });
});
