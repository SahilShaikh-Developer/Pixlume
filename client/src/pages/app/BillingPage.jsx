import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { envConfig } from '../../config/env.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { billingService } from '../../services/billingService.js';
import { formatCurrencyPaise, formatDate } from '../../utils/formatters.js';
import { openRazorpayTestCheckout } from '../../utils/razorpayCheckout.js';

export function BillingPage() {
  const { updateCredits, updateSubscription } = useAuth();
  const { showToast } = useToast();

  const [state, setState] = useState({
    loading: true,
    error: null,
    plans: [],
    checkoutEnabled: false,
    checkout: null,
    subscription: null,
    credits: null,
    payments: [],
    transactions: [],
  });

  const [creatingOrder, setCreatingOrder] = useState(false);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);

  const loadBilling = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const [plansData, billingState, credits, paymentRes, txRes] = await Promise.all([
        billingService.getPlans(),
        billingService.getCurrentBillingState(),
        billingService.getCreditBalance(),
        billingService.getPaymentHistory({ limit: 10 }),
        billingService.getCreditTransactions({ limit: 20 }),
      ]);

      const subscription = billingState.subscription;
      const checkout = billingState.checkout;

      setState({
        loading: false,
        error: null,
        plans: plansData.plans || [],
        checkoutEnabled: Boolean(plansData.checkoutEnabled),
        checkout,
        subscription,
        credits,
        payments: paymentRes.payments || [],
        transactions: txRes.transactions || [],
      });

      if (credits) updateCredits(credits);
      if (subscription) updateSubscription(subscription);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err.message || 'Unable to load billing information.',
      }));
    }
  }, [updateCredits, updateSubscription]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const applyPaymentSuccess = async (res) => {
    if (res.credits) updateCredits(res.credits);
    if (res.subscription) updateSubscription(res.subscription);
    const addedCredits = res.credits?.monthlyAllowance || 100;
    showToast({
      title: 'Pro 30-day pass activated',
      message: `${addedCredits} monthly AI credits added cleanly.`,
    });
    await loadBilling();
  };

  const handleStartUpgrade = async () => {
    setCreatingOrder(true);
    setCheckoutError(null);
    try {
      const order = await billingService.createProOrder();
      if (import.meta.env.DEV && !import.meta.env.PROD && envConfig.useMockApi) {
        setCheckoutOrder(order);
        setCreatingOrder(false);
        return;
      }

      await openRazorpayTestCheckout(order, {
        allowProductionTestMode: Boolean(
          state.checkout?.enabled && state.checkout?.isProductionTestMode
        ),
        onSuccess: async (rzpResponse) => {
          setVerifying(true);
          try {
            const res = await billingService.verifyPayment({
              razorpayOrderId: rzpResponse.razorpay_order_id,
              razorpayPaymentId: rzpResponse.razorpay_payment_id,
              razorpaySignature: rzpResponse.razorpay_signature,
            });
            await applyPaymentSuccess(res);
          } catch (err) {
            setCheckoutError({ code: err.code, message: err.message });
          } finally {
            setVerifying(false);
            setCreatingOrder(false);
          }
        },
        onFailure: (failure) => {
          setCheckoutError(failure);
          setCreatingOrder(false);
        },
        onDismiss: () => {
          setCreatingOrder(false);
        },
      });
    } catch (err) {
      setCheckoutError({ code: err.code, message: err.message });
      setCreatingOrder(false);
    }
  };

  const handleSimulateRazorpayVerify = async (signatureOverride) => {
    if (!checkoutOrder) return;
    setVerifying(true);
    setCheckoutError(null);
    try {
      const res = await billingService.verifyPayment({
        razorpayOrderId: checkoutOrder.orderId,
        razorpayPaymentId: `pay_test_${Date.now().toString(36)}`,
        razorpaySignature: signatureOverride || `sig_valid_${checkoutOrder.orderId}`,
      });
      setCheckoutOrder(null);
      await applyPaymentSuccess(res);
    } catch (err) {
      setCheckoutError({ code: err.code, message: err.message });
    } finally {
      setVerifying(false);
    }
  };

  const isPro = state.subscription?.planCode === 'pro' && state.subscription?.status === 'active';
  const isProdTestCheckout = Boolean(state.checkout?.enabled && state.checkout?.isProductionTestMode);
  const checkoutEnabled = state.checkout ? Boolean(state.checkout.enabled) : state.checkoutEnabled;
  const avail = state.credits?.availableCredits ?? 0;
  const allowance = state.credits?.monthlyAllowance ?? 5;
  const pct = allowance > 0 ? Math.min(100, Math.round((avail / allowance) * 100)) : 0;

  return (
    <AppShell title="Billing">
      <div>
        <h1 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
          Billing & Plan
        </h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          Manage your 30-day manual renewal plan, monthly credits, and payment receipts.
        </p>
      </div>

      {state.error && <ErrorAlert message={state.error} onRetry={loadBilling} />}

      {state.loading ? (
        <div className="space-y-gutter-lg">
          <Skeleton className="h-36 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1200px] space-y-gutter-lg">
          {isProdTestCheckout && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border-2 border-primary bg-surface-container p-gutter-md text-body-sm"
            >
              <MaterialIcon name="science" className="mt-0.5 text-primary" size="text-[20px]" />
              <div className="space-y-1">
                <p className="font-mono text-label-md font-bold tracking-wide text-primary">
                  TEST MODE - NO REAL PAYMENT
                </p>
                <p className="text-on-surface-variant">
                  Temporary Razorpay Test Mode is enabled strictly for this allowlisted production
                  account. No real money is charged, commercial pricing remains unapproved, and test
                  transactions are stored separately from future live payment records.
                </p>
              </div>
            </div>
          )}

          {/* Current Usage Summary */}
          <Card className="p-gutter-lg">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-title-lg text-on-surface">
                    {isPro ? 'Pro Plan · Active' : 'Free Plan · Active'}
                  </h2>
                  <Badge tone={isPro ? 'primary' : 'neutral'}>{isPro ? 'PRO' : 'FREE'}</Badge>
                  {isPro && state.subscription?.paymentMode === 'test' && (
                    <Badge tone="neutral">TEST PASS</Badge>
                  )}
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  {isPro
                    ? `30-day pass expires on ${formatDate(state.subscription?.currentPeriodEnd)} · Manual renewal (no auto-charge)`
                    : `Next monthly Free cycle resets ${formatDate(state.credits?.periodEnd)}`}
                </p>
              </div>
              <p className="font-mono text-title-lg text-primary tabular-nums">
                {avail} / {allowance} credits left
              </p>
            </div>

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
              <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
          </Card>

          {checkoutError && (
            <ErrorAlert
              code={checkoutError.code}
              message={checkoutError.message}
              onDismiss={() => setCheckoutError(null)}
            />
          )}

          {/* Plan Comparison (No Yearly Toggle, No 500 MB Quota) */}
          <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
            {state.plans.map((plan) => {
              const planIsPro = plan.code === 'pro';
              const isCurrentPlan = (planIsPro && isPro) || (!planIsPro && !isPro);

              return (
                <Card
                  key={plan.code}
                  highlighted={planIsPro}
                  className="flex flex-col justify-between p-gutter-lg"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-headline-sm text-on-surface">{plan.name}</h3>
                      {isCurrentPlan ? (
                        <Badge tone="success">Current</Badge>
                      ) : planIsPro ? (
                        <Badge tone="primary">RECOMMENDED</Badge>
                      ) : null}
                    </div>

                    <div>
                      <p className="font-mono text-headline-md text-on-surface tabular-nums">
                        {planIsPro
                          ? isProdTestCheckout
                            ? state.checkout.proPriceLabel ||
                              formatCurrencyPaise(state.checkout.proPricePaise, state.checkout.currency)
                            : plan.priceLabel || formatCurrencyPaise(plan.pricePaise, plan.currency)
                          : '₹0 / month'}
                      </p>
                      <p className="text-body-sm text-on-surface-variant">
                        {planIsPro
                          ? isProdTestCheckout
                            ? 'TEST MODE - NO REAL PAYMENT · One-time 30-day test pass'
                            : 'One-time 30-day pass · Commercial pricing pending approval'
                          : 'Free starter tier'}
                      </p>
                    </div>

                    <ul className="space-y-2 pt-2">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-body-sm text-on-surface-variant">
                          <MaterialIcon
                            name={planIsPro ? 'check_circle' : 'check'}
                            filled={planIsPro}
                            className="mt-0.5 text-primary"
                            size="text-[18px]"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-gutter-lg">
                    {!planIsPro ? (
                      <Button variant="secondary" className="w-full" disabled>
                        {isPro ? 'Included Fallback After Pro Expiry' : 'Current Plan'}
                      </Button>
                    ) : isPro ? (
                      <Button variant="secondary" className="w-full" disabled>
                        Active Until {formatDate(state.subscription?.currentPeriodEnd)}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        className="w-full"
                        loading={creatingOrder}
                        disabled={!checkoutEnabled || creatingOrder}
                        onClick={handleStartUpgrade}
                      >
                        <MaterialIcon name="bolt" />
                        {checkoutEnabled
                          ? isProdTestCheckout
                            ? 'Start Test Upgrade (30 Days)'
                            : 'Upgrade to Pro (30 Days)'
                          : 'Pro Checkout Pending'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Payment History Table */}
          <Card className="p-gutter-lg">
            <div className="mb-gutter-md flex items-center justify-between gap-2">
              <h2 className="text-title-lg text-on-surface">Payment History</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {isProdTestCheckout ? 'TEST MODE - NO REAL PAYMENT' : 'Razorpay Orders'}
              </span>
            </div>

            {state.payments.length === 0 ? (
              <p className="py-4 text-body-sm text-on-surface-variant">
                No completed Pro pass purchases yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-body-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-label-md text-on-surface-variant">
                      <th scope="col" className="py-2.5 pr-4">Date</th>
                      <th scope="col" className="py-2.5 pr-4">Plan</th>
                      <th scope="col" className="py-2.5 pr-4">Mode</th>
                      <th scope="col" className="py-2.5 pr-4">Amount</th>
                      <th scope="col" className="py-2.5 pr-4">Status</th>
                      <th scope="col" className="py-2.5">Receipt / Ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.payments.map((p) => (
                      <tr key={p.id} className="border-b border-outline-variant/60">
                        <td className="py-3 pr-4 font-mono tabular-nums">{formatDate(p.createdAt)}</td>
                        <td className="py-3 pr-4 font-medium text-on-surface">Pro 30-Day Pass</td>
                        <td className="py-3 pr-4">
                          <Badge tone={p.environmentMode === 'test' ? 'primary' : 'neutral'}>
                            {p.environmentMode === 'test'
                              ? 'TEST MODE'
                              : p.environmentMode === 'live'
                                ? 'LIVE'
                                : 'UNKNOWN'}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {formatCurrencyPaise(p.amountPaise, p.currency)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={p.status === 'captured' ? 'success' : 'neutral'}>{p.status}</Badge>
                        </td>
                        <td className="py-3 font-mono text-mono-sm text-on-surface-variant">
                          {p.receiptNumber || p.razorpayOrderId}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Credit Activity Table */}
          <Card className="p-gutter-lg">
            <div className="mb-gutter-md flex items-center justify-between">
              <h2 className="text-title-lg text-on-surface">Credit Activity</h2>
              <span className="text-body-sm text-on-surface-variant">Immutable audit ledger</span>
            </div>

            {state.transactions.length === 0 ? (
              <p className="py-4 text-body-sm text-on-surface-variant">No credit ledger entries yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-body-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-label-md text-on-surface-variant">
                      <th scope="col" className="py-2.5 pr-4">Action</th>
                      <th scope="col" className="py-2.5 pr-4">Asset / Detail</th>
                      <th scope="col" className="py-2.5 pr-4">Date</th>
                      <th scope="col" className="py-2.5 text-right">Credits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.transactions.map((tx) => (
                      <tr key={tx.id} className="border-b border-outline-variant/60">
                        <td className="py-3 pr-4 font-medium text-on-surface">{tx.description}</td>
                        <td className="py-3 pr-4 font-mono text-mono-sm text-on-surface-variant">
                          {tx.assetName || tx.type}
                        </td>
                        <td className="py-3 pr-4 font-mono text-mono-sm tabular-nums text-on-surface-variant">
                          {formatDate(tx.createdAt)}
                        </td>
                        <td
                          className={`py-3 text-right font-mono font-semibold tabular-nums ${
                            tx.amount > 0 ? 'text-primary' : tx.amount < 0 ? 'text-on-surface' : 'text-on-surface-variant'
                          }`}
                        >
                          {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Simulated Razorpay Test Checkout Modal (Dev/Phase 2 Mock Only) */}
      {import.meta.env.DEV && !import.meta.env.PROD && envConfig.useMockApi && (
        <Modal
          isOpen={Boolean(checkoutOrder)}
          onClose={() => !verifying && setCheckoutOrder(null)}
          title="Razorpay Checkout (Test Mode Simulation)"
          maxWidth="max-w-md"
        >
          {checkoutOrder && (
            <div className="space-y-4">
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 text-body-sm">
                <p className="font-mono text-mono-sm text-primary">
                  ENV: {envConfig.appEnv.toUpperCase()} · TEST ORDER
                </p>
                <p className="mt-2 flex justify-between">
                  <span className="text-on-surface-variant">Order ID</span>
                  <span className="font-mono">{checkoutOrder.orderId}</span>
                </p>
                <p className="mt-1 flex justify-between">
                  <span className="text-on-surface-variant">Amount</span>
                  <span className="font-mono text-primary">
                    {formatCurrencyPaise(checkoutOrder.amountPaise, checkoutOrder.currency)}
                  </span>
                </p>
                <p className="mt-1 flex justify-between">
                  <span className="text-on-surface-variant">Customer</span>
                  <span>{checkoutOrder.prefill?.email}</span>
                </p>
              </div>

              <div className="space-y-2">
                <Button
                  variant="primary"
                  className="w-full"
                  loading={verifying}
                  onClick={() => handleSimulateRazorpayVerify()}
                >
                  Complete Test Payment
                </Button>
                <Button
                  variant="danger"
                  className="w-full"
                  disabled={verifying}
                  onClick={() => handleSimulateRazorpayVerify('invalid')}
                >
                  Simulate Signature Verification Failure
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </AppShell>
  );
}
