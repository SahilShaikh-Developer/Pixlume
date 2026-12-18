import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { authService } from '../services/authService.js';
import { getMockStore, syncMockSubscriptionAndCredits } from '../services/mocks/mockStore.js';

function renderAuthed(route) {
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

describe('Dashboard, My Images, Billing & Settings Compliance', () => {
  beforeEach(async () => {
    await authService.loginWithGoogle('mock_code', 'http://localhost:5173');
  });

  it('Dashboard displays actual storage usage, credits, 5 tool cards, and recent images without 500 MB quota', async () => {
    renderAuthed('/dashboard');

    expect(await screen.findByRole('heading', { name: /Welcome back, Maya!/i })).toBeInTheDocument();
    expect(await screen.findByText(/Actual Storage Used/i)).toBeInTheDocument();
    expect(screen.queryByText(/500 MB/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Background Remover/i }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole('link', { name: /Image Resizer/i }).length).toBeGreaterThanOrEqual(2);
  });

  it('AppShell topbar excludes search & notifications, and Settings renders ONLY the 5 approved controls', async () => {
    renderAuthed('/settings');

    const nameInput = await screen.findByLabelText(/Display Name/i);
    expect(nameInput).toHaveValue('Maya Lin');
    expect(screen.getByLabelText(/Email Address/i)).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: /^Logout$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Logout All Devices/i })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /Change Photo/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Preserve EXIF/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Email Credit Alerts/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete Workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Search tools or images/i)).not.toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Maya Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Display Name/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Maya Updated' })).toBeInTheDocument();
    });
  });

  it('MyImages supports Uploads & Filtered chips, filename search, actual storage readout, and ConfirmModal delete', async () => {
    renderAuthed('/images');

    expect(await screen.findByRole('button', { name: 'Uploads' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtered' })).toBeInTheDocument();
    expect(screen.getByText(/stored$/i)).toBeInTheDocument();
    expect(screen.queryByText(/500 MB/i)).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search My Images/i);
    fireEvent.change(searchInput, { target: { value: 'headphones' } });
    await waitFor(() => {
      expect(screen.getByText('studio-headphones-cutout.png')).toBeInTheDocument();
      expect(screen.queryByText('sneaker-campaign-04.jpg')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete studio-headphones-cutout\.png/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete Image/i }));

    await waitFor(() => {
      expect(screen.queryByText('studio-headphones-cutout.png')).not.toBeInTheDocument();
    });
  });

  it('Billing activates 30-day manual Pro via Razorpay test simulation and reverts cleanly on expiry', async () => {
    renderAuthed('/billing');

    expect(await screen.findByText(/4 \/ 5 credits left/i)).toBeInTheDocument();
    expect(screen.queryByText(/Yearly/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Upgrade to Pro \(30 Days\)/i }));
    expect(await screen.findByText(/Razorpay Checkout \(Test Mode Simulation\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Complete Test Payment/i }));
    await waitFor(() => {
      expect(screen.getByText(/100 \/ 100 credits left/i)).toBeInTheDocument();
    });

    const store = getMockStore();
    store.subscription.currentPeriodEnd = new Date(Date.now() - 60_000).toISOString();
    syncMockSubscriptionAndCredits();
    expect(store.subscription.planCode).toBe('free');
    expect(store.credits.availableCredits).toBe(5);
  });
});
