import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { authService } from '../services/authService.js';
import { dispatchMockRequest } from '../services/mocks/mockRouter.js';

function renderRoute(route) {
  return render(
    <MemoryRouter
      initialEntries={[route]}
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

describe('Public Routes & Frozen Section 3.7 Mock Contract Shapes', () => {
  it('renders Landing, Pricing, About, Privacy, Terms, and 404 cleanly', async () => {
    renderRoute('/');
    expect(await screen.findByRole('heading', { name: /Your Images\. Reimagined with AI\./i })).toBeInTheDocument();

    renderRoute('/pricing');
    expect(await screen.findByRole('heading', { name: /Choose the workspace capacity you need/i })).toBeInTheDocument();

    renderRoute('/about');
    expect(await screen.findByRole('heading', { name: /Precision dark-studio editing/i })).toBeInTheDocument();

    renderRoute('/privacy');
    expect(await screen.findByRole('heading', { name: /Privacy Policy/i })).toBeInTheDocument();

    renderRoute('/terms');
    expect(await screen.findByRole('heading', { name: /Terms and Conditions/i })).toBeInTheDocument();

    renderRoute('/this-route-does-not-exist');
    expect(await screen.findByRole('heading', { name: /Page not found/i })).toBeInTheDocument();
  });

  it('mock router returns exact Section 3.7 envelopes for /health and /subscriptions/plans', async () => {
    const health = await dispatchMockRequest({ method: 'GET', url: '/health', mockDelayMs: 0 });
    expect(health.status).toBe(200);
    expect(health.data).toEqual({
      success: true,
      data: { status: 'ok', database: 'connected', uptimeSeconds: 420 },
    });

    await authService.loginWithGoogle('mock_code', 'http://localhost:5173');
    const plansRes = await dispatchMockRequest({ method: 'GET', url: '/subscriptions/plans', mockDelayMs: 0 });
    expect(plansRes.data.data.plans).toHaveLength(2);
    expect(plansRes.data.data.plans[1].pricePaise).toBe(19900);
    expect(plansRes.data.data.plans[1].isPriceConfirmed).toBe(false);
  });
});
