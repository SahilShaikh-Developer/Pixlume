import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { BillingPage } from '../pages/app/BillingPage.jsx';
import { billingService } from '../services/billingService.js';

function renderBilling() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <AuthProvider>
          <BillingPage />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Production Test-Mode Billing UI & Checkout Guard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock('../config/env.js');
    vi.resetModules();
    delete window.Razorpay;
  });

  const basePlans = {
    checkoutEnabled: false,
    plans: [
      {
        code: 'free',
        name: 'Free Plan',
        pricePaise: 0,
        currency: 'INR',
        features: ['5 monthly credits'],
      },
      {
        code: 'pro',
        name: 'Pro Plan',
        pricePaise: null,
        priceLabel: 'Pricing Pending',
        isPriceConfirmed: false,
        currency: 'INR',
        features: ['100 credits per 30-day pass'],
      },
    ],
  };

  it('shows TEST MODE - NO REAL PAYMENT banner, test price, and TEST MODE history badges for allowlisted account', async () => {
    vi.spyOn(billingService, 'getPlans').mockResolvedValue(basePlans);
    vi.spyOn(billingService, 'getCurrentBillingState').mockResolvedValue({
      subscription: {
        id: 'sub_1',
        planCode: 'free',
        status: 'active',
        currentPeriodEnd: null,
        paymentMode: null,
        manualRenewalOnly: true,
      },
      checkout: {
        enabled: true,
        isProductionTestMode: true,
        mode: 'test',
        proPricePaise: 19900,
        proPriceLabel: '₹199',
        currency: 'INR',
      },
    });
    vi.spyOn(billingService, 'getCreditBalance').mockResolvedValue({
      availableCredits: 5,
      monthlyAllowance: 5,
      periodEnd: new Date(Date.now() + 86400_000).toISOString(),
    });
    vi.spyOn(billingService, 'getPaymentHistory').mockResolvedValue({
      payments: [
        {
          id: 'pay_1',
          planCode: 'pro',
          amountPaise: 19900,
          currency: 'INR',
          status: 'captured',
          environmentMode: 'test',
          isProductionTestTransaction: true,
          receiptNumber: 'PIX-TEST-001',
          createdAt: new Date().toISOString(),
        },
      ],
      meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    });
    vi.spyOn(billingService, 'getCreditTransactions').mockResolvedValue({
      transactions: [],
      meta: { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
    });

    renderBilling();

    await waitFor(() => {
      expect(screen.getAllByText(/TEST MODE - NO REAL PAYMENT/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText('₹199')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Start Test Upgrade \(30 Days\)/i })).toBeEnabled();
    expect(screen.getByText('TEST MODE')).toBeInTheDocument();
    expect(screen.getByText('PIX-TEST-001')).toBeInTheDocument();
  });

  it('keeps checkout disabled and hides test pricing/banners for non-allowlisted users', async () => {
    vi.spyOn(billingService, 'getPlans').mockResolvedValue(basePlans);
    vi.spyOn(billingService, 'getCurrentBillingState').mockResolvedValue({
      subscription: {
        id: 'sub_2',
        planCode: 'free',
        status: 'active',
        currentPeriodEnd: null,
        paymentMode: null,
        manualRenewalOnly: true,
      },
      checkout: {
        enabled: false,
        isProductionTestMode: false,
        mode: null,
        proPricePaise: null,
        proPriceLabel: null,
        currency: 'INR',
      },
    });
    vi.spyOn(billingService, 'getCreditBalance').mockResolvedValue({
      availableCredits: 5,
      monthlyAllowance: 5,
      periodEnd: new Date(Date.now() + 86400_000).toISOString(),
    });
    vi.spyOn(billingService, 'getPaymentHistory').mockResolvedValue({
      payments: [],
      meta: { page: 1, limit: 10, totalItems: 0, totalPages: 1 },
    });
    vi.spyOn(billingService, 'getCreditTransactions').mockResolvedValue({
      transactions: [],
      meta: { page: 1, limit: 20, totalItems: 0, totalPages: 1 },
    });

    renderBilling();

    expect(await screen.findByText('Pricing Pending')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pro Checkout Pending/i })).toBeDisabled();
    expect(screen.queryByText(/TEST MODE - NO REAL PAYMENT/i)).not.toBeInTheDocument();
    expect(screen.queryByText('₹199')).not.toBeInTheDocument();
  });

  it('guards openRazorpayTestCheckout in production: rejects unauthorized rzp_test_* and rzp_live_* in test mode, allows explicit authorized test order', async () => {
    vi.resetModules();
    vi.doMock('../config/env.js', () => ({
      envConfig: {
        appName: 'Pixlume',
        appEnv: 'production',
        isProd: true,
        isDev: false,
      },
    }));

    let capturedOptions = null;
    window.Razorpay = class MockRazorpay {
      constructor(opts) {
        capturedOptions = opts;
      }
      on() {}
      open() {}
    };

    const { openRazorpayTestCheckout } = await import('../utils/razorpayCheckout.js');

    // Unauthorized rzp_test_* in production is STILL rejected
    await expect(
      openRazorpayTestCheckout({
        orderId: 'order_unauth_test',
        razorpayKeyId: 'rzp_test_unauth',
        amountPaise: 19900,
        currency: 'INR',
      })
    ).rejects.toThrow(/forbidden in production/i);

    // rzp_live_* is rejected when allowProductionTestMode is active
    await expect(
      openRazorpayTestCheckout(
        {
          orderId: 'order_live_oops',
          razorpayKeyId: 'rzp_live_forbidden',
          amountPaise: 19900,
          currency: 'INR',
          environmentMode: 'test',
          isProductionTestMode: true,
        },
        { allowProductionTestMode: true }
      )
    ).rejects.toThrow(/Only Razorpay Test Mode keys/i);

    // Authorized production test order opens cleanly with TEST MODE description
    await openRazorpayTestCheckout(
      {
        orderId: 'order_auth_test',
        razorpayKeyId: 'rzp_test_prod_restricted',
        amountPaise: 19900,
        currency: 'INR',
        environmentMode: 'test',
        isProductionTestMode: true,
      },
      { allowProductionTestMode: true }
    );
    expect(capturedOptions.order_id).toBe('order_auth_test');
    expect(capturedOptions.description).toMatch(/TEST MODE - NO REAL PAYMENT/i);
  });
});
