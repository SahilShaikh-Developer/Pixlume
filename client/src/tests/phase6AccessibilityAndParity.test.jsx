import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BeforeAfterSlider } from '../components/editor/BeforeAfterSlider.jsx';
import { ImageUploader } from '../components/editor/ImageUploader.jsx';
import { PublicNavbar } from '../components/layout/PublicNavbar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Switch } from '../components/ui/Switch.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { BillingPage } from '../pages/app/BillingPage.jsx';
import { LandingPage } from '../pages/public/LandingPage.jsx';
import { authService } from '../services/authService.js';
import { billingService } from '../services/billingService.js';
import { setAccessToken, setCsrfToken } from '../services/apiClient.js';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog Trigger
      </button>
      <button type="button">Outside Background Button</button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Confirm Action">
        <p>Focusable modal content</p>
        <Button size="sm" onClick={() => setOpen(false)}>
          Inner Confirm
        </Button>
      </Modal>
    </div>
  );
}

describe('Phase 6 WCAG 2.1 AA Accessibility, Touch Targets & Visual Parity', () => {
  beforeEach(() => {
    setAccessToken(null);
    setCsrfToken(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Modal traps Tab/Shift+Tab inside dialog, closes on Escape, and restores focus to trigger', () => {
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: /Open Dialog Trigger/i });
    const outside = screen.getByRole('button', { name: /Outside Background Button/i });

    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /Confirm Action/i });
    const closeBtn = screen.getByRole('button', { name: /Close modal/i });
    const innerConfirm = screen.getByRole('button', { name: /Inner Confirm/i });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(closeBtn.className).toContain('h-11 w-11');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tabbing past last focusable cycles back to first focusable inside modal (Close modal)
    innerConfirm.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);
    expect(document.activeElement).not.toBe(outside);

    // Shift+Tab on first focusable cycles backward to last focusable inside modal
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(innerConfirm);

    // Escape closes dialog and restores focus to original trigger button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('PublicNavbar mobile drawer closes on Escape, restores focus to toggle, and keeps 44px links', async () => {
    const csrfSpy = vi.spyOn(authService, 'ensureCsrf').mockResolvedValue('csrf.sig');
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AuthProvider>
            <PublicNavbar />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(csrfSpy).toHaveBeenCalled());

    const toggle = screen.getByRole('button', { name: /Open navigation menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const mobileDrawer = document.getElementById('public-mobile-menu');
    expect(mobileDrawer).toBeTruthy();
    const drawerLinks = mobileDrawer.querySelectorAll('a');
    expect(drawerLinks.length).toBeGreaterThanOrEqual(4);
    for (const link of drawerLinks) {
      expect(link.className).toContain('min-h-[44px]');
    }

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('public-mobile-menu')).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it('ImageUploader dropzone supports Enter/Space activation with zero nested <button> controls', () => {
    render(<ImageUploader onImageSelected={vi.fn()} />);

    const dropzone = screen.getByRole('button', {
      name: /Drop image here or press Enter to browse files/i,
    });
    expect(dropzone.querySelectorAll('button').length).toBe(0);

    const fileInput = screen.getByLabelText(/Browse image file/i);
    const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

    fireEvent.keyDown(dropzone, { key: 'Enter' });
    fireEvent.keyDown(dropzone, { key: ' ' });
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('BeforeAfterSlider handles Home/End/Arrow keys and maintains 44px drag handle', () => {
    render(
      <BeforeAfterSlider beforeSrc="/a.svg" afterSrc="/b.svg" initialPercent={45} />
    );

    const slider = screen.getByRole('slider', {
      name: /Before and after split comparison position/i,
    });
    expect(slider.className).toContain('h-11 w-11');

    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider).toHaveAttribute('aria-valuenow', '5');

    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider).toHaveAttribute('aria-valuenow', '95');

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute('aria-valuenow', '90');
  });

  it('Switch exposes at least a 44px vertical interactive target while preserving aria-checked', () => {
    const onChange = vi.fn();
    render(
      <Switch id="test-switch" label="Vignette toggle" checked={false} onChange={onChange} />
    );

    const sw = screen.getByRole('switch', { name: /Vignette toggle/i });
    expect(sw.className).toContain('min-h-[44px]');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('LandingPage exposes semantic landmarks and expands interactive FAQ details cleanly', async () => {
    vi.spyOn(authService, 'ensureCsrf').mockResolvedValue('csrf.sig');
    vi.spyOn(billingService, 'getPlans').mockResolvedValue({
      checkoutEnabled: false,
      plans: [
        { code: 'free', name: 'Free', pricePaise: 0, monthlyCredits: 5, features: ['5 credits'] },
        {
          code: 'pro',
          name: 'Pro',
          pricePaise: 19900,
          priceLabel: 'Configurable',
          durationDays: 30,
          monthlyCredits: 100,
          features: ['100 credits'],
        },
      ],
    });

    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AuthProvider>
            <LandingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(container.querySelector('header')).toBeTruthy();
    expect(container.querySelector('main')).toBeTruthy();
    expect(container.querySelector('footer')).toBeTruthy();
    expect(await screen.findByText(/Pro Checkout Pending/i)).toBeInTheDocument();

    const detailsList = container.querySelectorAll('details');
    expect(detailsList.length).toBeGreaterThanOrEqual(2);
    expect(detailsList[0].open).toBe(true);
    expect(detailsList[1].open).toBe(false);
    detailsList[1].open = true;
    expect(detailsList[1].open).toBe(true);
  });

  it('BillingPage tables render accessible scope="col" headers inside overflow-x-auto containers', async () => {
    vi.spyOn(authService, 'ensureCsrf').mockResolvedValue('csrf.sig');
    vi.spyOn(billingService, 'getPlans').mockResolvedValue({
      checkoutEnabled: false,
      plans: [
        { code: 'free', name: 'Free', pricePaise: 0, monthlyCredits: 5, features: ['5 credits'] },
        {
          code: 'pro',
          name: 'Pro',
          pricePaise: 19900,
          priceLabel: 'Configurable',
          durationDays: 30,
          monthlyCredits: 100,
          features: ['100 credits'],
        },
      ],
    });
    vi.spyOn(billingService, 'getCurrentBillingState').mockResolvedValue({
      subscription: {
        planCode: 'free',
        status: 'active',
      },
      checkout: null,
    });
    vi.spyOn(billingService, 'getCreditBalance').mockResolvedValue({
      availableCredits: 5,
      monthlyAllowance: 5,
      usedThisPeriod: 0,
    });
    vi.spyOn(billingService, 'getPaymentHistory').mockResolvedValue({
      payments: [
        {
          id: 'p1',
          createdAt: '2026-12-10T10:00:00.000Z',
          planCode: 'pro',
          amountPaise: 19900,
          currency: 'INR',
          status: 'captured',
          environmentMode: 'test',
          receiptNumber: 'RCPT-001',
        },
      ],
    });
    vi.spyOn(billingService, 'getCreditTransactions').mockResolvedValue({
      transactions: [
        {
          id: 't1',
          type: 'monthly_reset',
          description: 'Monthly allowance',
          createdAt: '2026-12-01T00:00:00.000Z',
          amount: 5,
        },
      ],
    });

    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AuthProvider>
            <BillingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('RCPT-001')).toBeInTheDocument();
    });

    const tables = container.querySelectorAll('table');
    expect(tables.length).toBe(2);
    for (const tbl of tables) {
      expect(tbl.parentElement.className).toContain('overflow-x-auto');
      const headers = tbl.querySelectorAll('th');
      expect(headers.length).toBeGreaterThanOrEqual(4);
      for (const th of headers) {
        expect(th).toHaveAttribute('scope', 'col');
      }
    }
  });

  it('Design System tokens enforce dark-only palette, Neon Lime focus ring, Poppins/Source Code Pro, and zero purple/blue/pink or backdrop-blur', () => {
    const clientRoot = path.resolve(process.cwd());
    const css = fs.readFileSync(path.join(clientRoot, 'src/index.css'), 'utf8');
    const tailwindCfg = fs.readFileSync(path.join(clientRoot, 'tailwind.config.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(clientRoot, 'index.html'), 'utf8');

    expect(css).toContain('color-scheme: dark;');
    expect(css).toContain('#d5ff40');
    expect(css).toContain('focus-visible');
    expect(tailwindCfg).toContain("'neon-lime': '#D5FF40'");
    expect(tailwindCfg).toContain("'almost-black': '#0F0F0F'");
    expect(tailwindCfg).toContain("charcoal: '#1A1A1A'");
    expect(indexHtml).toContain('Poppins');
    expect(indexHtml).toContain('Source+Code+Pro');
    expect(indexHtml).toContain('Material+Symbols+Outlined');

    const scanDirs = ['src/components', 'src/pages', 'src/context'];
    const forbiddenRegex =
      /backdrop-blur|(?:bg|text|border)-(?:purple|indigo|violet|blue|pink|sky)-/;

    const walk = (dir) => {
      const fullDir = path.join(clientRoot, dir);
      for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
        const entryPath = path.join(fullDir, entry.name);
        if (entry.isDirectory()) {
          walk(path.relative(clientRoot, entryPath));
        } else if (/\.(js|jsx|css)$/.test(entry.name)) {
          const content = fs.readFileSync(entryPath, 'utf8');
          expect(content, `Forbidden visual token in ${entryPath}`).not.toMatch(forbiddenRegex);
        }
      }
    };

    for (const d of scanDirs) walk(d);
  });
});
