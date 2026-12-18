import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { billingService } from '../../services/billingService.js';

export function PricingPage() {
  const { isAuthenticated } = useAuth();
  const [plansState, setPlansState] = useState({ loading: true, error: null, data: null });

  const loadPlans = () => {
    setPlansState({ loading: true, error: null, data: null });
    billingService
      .getPlans()
      .then((data) => setPlansState({ loading: false, error: null, data }))
      .catch((err) => setPlansState({ loading: false, error: err.message, data: null }));
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const upgradeLink = isAuthenticated ? '/billing' : '/login?redirect=%2Fbilling';
  const freeLink = isAuthenticated ? '/dashboard' : '/login';

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-page-margin-mobile py-section md:px-gutter-xl">
        <div className="mb-gutter-xl space-y-3 text-center">
          <Badge tone="container">Transparent Plans · Manual Renewal</Badge>
          <h1 className="text-display-md-mobile font-bold text-on-surface md:text-display-md">
            Choose the workspace capacity you need
          </h1>
          <p className="mx-auto max-w-2xl text-body-lg text-on-surface-variant">
            No auto-renewing traps or hidden quotas. Start free and activate a 30-day Pro pass whenever your studio volume scales up.
          </p>
        </div>

        {plansState.loading && (
          <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
            <Skeleton className="h-96 w-full rounded-xl" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        )}

        {plansState.error && <ErrorAlert message={plansState.error} onRetry={loadPlans} />}

        {!plansState.loading && plansState.data && (
          <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
            {plansState.data.plans.map((plan) => {
              const isPro = plan.code === 'pro';
              return (
                <section
                  key={plan.code}
                  className={`flex flex-col justify-between rounded-xl bg-surface-container p-gutter-xl ${
                    isPro ? 'border-2 border-primary' : 'border border-outline-variant'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-headline-sm text-on-surface">{plan.name}</h2>
                      <Badge tone={isPro ? 'primary' : 'neutral'}>
                        {isPro ? 'RECOMMENDED' : 'Starter'}
                      </Badge>
                    </div>

                    <div>
                      <p className="font-mono text-headline-md text-on-surface tabular-nums">
                        {isPro ? plan.priceLabel || 'Configurable' : '₹0'}
                      </p>
                      <p className="text-body-sm text-on-surface-variant">
                        {isPro
                          ? `${plan.durationDays || 30}-day manual renewal · Pending final commercial price approval`
                          : 'Free monthly credit reset'}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-body-md text-on-surface-variant">
                          <MaterialIcon
                            name={isPro ? 'check_circle' : 'check'}
                            filled={isPro}
                            className="mt-0.5 text-primary"
                            size="text-[18px]"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={isPro ? upgradeLink : freeLink}
                    className={`mt-gutter-xl inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md px-6 font-semibold transition-colors duration-state-change ${
                      isPro
                        ? 'bg-primary text-on-primary hover:bg-on-primary-container'
                        : 'border border-outline-variant bg-surface-container-high text-on-surface hover:border-outline'
                    }`}
                  >
                    {isPro ? (
                      <>
                        <MaterialIcon name="bolt" size="text-[18px]" />
                        {plansState.data.checkoutEnabled ? 'Upgrade to Pro' : 'Pro Checkout Pending'}
                      </>
                    ) : (
                      'Get Started Free'
                    )}
                  </Link>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
