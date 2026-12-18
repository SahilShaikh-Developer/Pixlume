import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import cameraOriginalUrl from '../../assets/camera-original.svg';
import cameraCutoutUrl from '../../assets/camera-cutout.svg';
import portraitOriginalUrl from '../../assets/portrait-original.svg';
import portraitCutoutUrl from '../../assets/portrait-cutout.svg';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import { BeforeAfterSlider } from '../../components/editor/BeforeAfterSlider.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { envConfig } from '../../config/env.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { billingService } from '../../services/billingService.js';

const FAQS = [
  {
    q: 'Which image formats and file limits are supported?',
    a: `Pixlume supports JPG, JPEG, PNG, and WebP images. Current configurable upload defaults are ${envConfig.maxUploadSizeMb} MB max file size and ${envConfig.maxUploadMegapixels} MP max pixel area.`,
  },
  {
    q: 'How does the transparent background remover work?',
    a: 'AI background removal runs securely on the server via ClearBackdrop and outputs a crisp transparent PNG ready for inspection over checkerboard, dark, or white studio backdrops.',
  },
  {
    q: 'Do resize, compression, filters, and format conversion use credits?',
    a: 'In the default MVP configuration, Resizer, Compressor, Image Filters, and Format Converter tools are free to use while AI Background Removal consumes 1 credit per cutout.',
  },
  {
    q: 'How does Pro plan billing work?',
    a: 'Pro is a one-time 30-day manual renewal pass with expanded monthly credits and zero automatic recurring billing. When your 30-day period ends, your workspace returns cleanly to the Free plan until you renew manually.',
  },
  {
    q: 'What happens to my credit if AI background removal fails?',
    a: 'Pixlume uses durable operation recovery and an immutable audit ledger. If ClearBackdrop is rate-limited, times out, or produces an oversized PNG, your credit is refunded automatically.',
  },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [plansState, setPlansState] = useState({
    loading: true,
    error: null,
    data: { plans: [], checkoutEnabled: false },
  });

  const loadPlans = useCallback(() => {
    setPlansState((prev) => ({ ...prev, loading: true, error: null }));
    billingService
      .getPlans()
      .then((res) => {
        setPlansState({
          loading: false,
          error: null,
          data: res || { plans: [], checkoutEnabled: false },
        });
      })
      .catch((err) => {
        setPlansState({
          loading: false,
          error: err.message || 'Unable to load subscription plans.',
          data: { plans: [], checkoutEnabled: false },
        });
      });
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const freePlan = plansState.data.plans.find((p) => p.code === 'free');
  const proPlan = plansState.data.plans.find((p) => p.code === 'pro');
  const checkoutEnabled = Boolean(plansState.data.checkoutEnabled);
  const ctaPrimaryTarget = isAuthenticated ? '/dashboard' : '/login';
  const upgradeTarget = isAuthenticated ? '/billing' : '/login?redirect=%2Fbilling';

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-section lg:py-section-lg">
          <div className="mx-auto grid max-w-marketing grid-cols-1 items-center gap-gutter-xl px-page-margin-mobile md:px-gutter-xl lg:grid-cols-12">
            <div className="space-y-gutter-lg lg:col-span-6">
              <Badge tone="container" className="px-3.5 py-1">
                <MaterialIcon name="auto_fix_high" size="text-[16px]" />
                Browser-Native AI Studio
              </Badge>

              <h1 className="text-display-lg-mobile font-bold tracking-tight text-on-surface md:text-display-lg">
                Your Images. Reimagined with AI.
              </h1>

              <p className="max-w-xl text-body-lg text-on-surface-variant">
                Upload, isolate transparent backgrounds with AI, resize for every social channel, compress without bloat, fine-tune 8 filters, and convert formats in one precision dark studio.
              </p>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <Link
                  to={ctaPrimaryTarget}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-md bg-primary px-6 py-3 text-title-sm font-semibold text-on-primary transition-colors duration-state-change hover:bg-on-primary-container"
                >
                  {isAuthenticated ? 'Open Studio Dashboard' : 'Start Editing Free'}
                  <MaterialIcon name="arrow_forward" size="text-[18px]" />
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-outline-variant bg-surface-container px-6 py-3 text-title-sm font-semibold text-on-surface transition-colors duration-state-change hover:border-outline hover:bg-surface-container-high"
                >
                  View Pricing
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-md text-body-sm text-on-surface-variant">
                <span className="inline-flex items-center gap-1.5">
                  <MaterialIcon name="check_circle" className="text-primary" size="text-[16px]" />
                  Google sign-in
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MaterialIcon name="check_circle" className="text-primary" size="text-[16px]" />
                  Free monthly credits
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MaterialIcon name="check_circle" className="text-primary" size="text-[16px]" />
                  PNG, JPG & WebP export
                </span>
              </div>
            </div>

            {/* Editor Workspace Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-xl border border-outline-variant bg-surface-container p-gutter-md">
                <div className="mb-gutter-sm flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                  <div className="flex items-center gap-2 text-label-md text-on-surface">
                    <MaterialIcon name="layers" className="text-primary" size="text-[18px]" />
                    <span>Studio Workspace Preview</span>
                  </div>
                  <Badge tone="success" mono>
                    AI Cutout · PNG Alpha
                  </Badge>
                </div>

                <div className="mb-gutter-sm flex flex-wrap gap-1.5">
                  {['Remove BG', 'Resize', 'Compress', 'Filters', 'Convert'].map((label, i) => (
                    <span
                      key={label}
                      className={`rounded-full px-3 py-1 text-label-sm ${
                        i === 0
                          ? 'bg-primary text-on-primary font-semibold'
                          : 'border border-outline-variant bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="relative overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high">
                    <img
                      src={cameraOriginalUrl}
                      alt="Original studio camera photograph"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-surface/90 px-2.5 py-0.5 text-label-sm text-on-surface">
                      Original
                    </span>
                  </div>
                  <div className="relative overflow-hidden rounded-lg border border-primary/50 checkerboard-light">
                    <img
                      src={cameraCutoutUrl}
                      alt="AI background-removed transparent camera cutout"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-primary px-2.5 py-0.5 text-label-sm font-semibold text-on-primary">
                      Background Removed
                    </span>
                  </div>
                </div>

                <div className="mt-gutter-sm flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 text-mono-sm font-mono text-on-surface-variant">
                  <span>2400 × 1800 px · 1.4 MB</span>
                  <span className="inline-flex items-center gap-1 text-primary">
                    <MaterialIcon name="download" size="text-[16px]" />
                    Ready to Export
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="bg-surface-container-low py-section">
          <div className="mx-auto max-w-marketing px-page-margin-mobile md:px-gutter-xl">
            <div className="mb-gutter-xl space-y-2">
              <p className="font-mono text-mono-sm uppercase tracking-wider text-primary">
                CORE CAPABILITIES
              </p>
              <h2 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-lg">
                Five precision tools in one unified workspace
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-6">
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:col-span-3">
                <div className="space-y-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary-container text-primary">
                    <MaterialIcon name="auto_fix_high" />
                  </div>
                  <h3 className="text-title-lg text-on-surface">AI Background Remover</h3>
                  <p className="text-body-md text-on-surface-variant">
                    Server-proxied cutouts with interactive before/after inspection over Checker, Dark, or White studio backdrops.
                  </p>
                </div>
                <Link
                  to={isAuthenticated ? '/tools/background-remover' : '/login?redirect=%2Ftools%2Fbackground-remover'}
                  className="inline-flex items-center gap-1.5 text-label-lg text-primary hover:underline"
                >
                  Try Background Remover
                  <MaterialIcon name="arrow_outward" size="text-[16px]" />
                </Link>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:col-span-3">
                <div className="space-y-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-high text-primary">
                    <MaterialIcon name="aspect_ratio" />
                  </div>
                  <h3 className="text-title-lg text-on-surface">Image Resizer</h3>
                  <p className="text-body-md text-on-surface-variant">
                    One-click social presets, HD 1080p, aspect-ratio lock, 4 crop strategies, and custom bounds up to 25 MP.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-mono-sm">
                  <span className="rounded border border-outline-variant bg-surface-container-high px-2.5 py-1.5 text-center">
                    1080×1080
                  </span>
                  <span className="rounded border border-outline-variant bg-surface-container-high px-2.5 py-1.5 text-center">
                    1080×1920
                  </span>
                  <span className="rounded border border-outline-variant bg-surface-container-high px-2.5 py-1.5 text-center">
                    1920×1080
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:col-span-2">
                <div className="space-y-2">
                  <MaterialIcon name="compress" className="text-primary" size="text-[28px]" />
                  <h3 className="text-title-lg text-on-surface">Image Compressor</h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Smart quality presets and custom compression with exact before/after byte reduction analytics.
                  </p>
                </div>
                <p className="font-mono text-mono-md text-primary tabular-nums">4.8 MB → 620 KB (-87%)</p>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:col-span-2">
                <div className="space-y-2">
                  <MaterialIcon name="tune" className="text-primary" size="text-[28px]" />
                  <h3 className="text-title-lg text-on-surface">Image Filters</h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Adjust all 8 filters non-destructively with individual resets, Hold for Original, and one-click Save & Download.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-mono-sm text-on-surface-variant">
                  <Badge>Grayscale</Badge>
                  <Badge>Contrast +24%</Badge>
                  <Badge>Vignette</Badge>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:col-span-2">
                <div className="space-y-2">
                  <MaterialIcon name="swap_horiz" className="text-primary" size="text-[28px]" />
                  <h3 className="text-title-lg text-on-surface">Format Converter</h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Convert assets seamlessly between JPG/JPEG, PNG, and WebP with transparency flattening warnings.
                  </p>
                </div>
                <p className="font-mono text-mono-md text-on-surface">JPG / PNG → WebP</p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-section">
          <div className="mx-auto max-w-marketing px-page-margin-mobile md:px-gutter-xl">
            <div className="mb-gutter-xl space-y-2">
              <p className="font-mono text-mono-sm uppercase tracking-wider text-primary">WORKFLOW</p>
              <h2 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-lg">
                Studio results in three steps
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-3">
              {[
                {
                  num: '01',
                  icon: 'cloud_upload',
                  title: 'Upload Your Image',
                  desc: `Drag & drop JPG, PNG, or WebP assets up to ${envConfig.maxUploadSizeMb} MB / ${envConfig.maxUploadMegapixels} MP or pick from your My Images gallery.`,
                },
                {
                  num: '02',
                  icon: 'auto_awesome',
                  title: 'Edit with Pixlume',
                  desc: 'Isolate transparent cutouts with AI or fine-tune dimensions, quality, 8 filters, and target format live.',
                },
                {
                  num: '03',
                  icon: 'download',
                  title: 'Download Your Result',
                  desc: 'Inspect quality with interactive previews, save every output automatically to My Images, and download cleanly.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl border border-outline-variant bg-surface-container p-gutter-lg"
                >
                  <div className="mb-gutter-md flex items-center justify-between">
                    <span className="font-mono text-mono-md text-primary">{step.num}</span>
                    <MaterialIcon name={step.icon} className="text-primary" />
                  </div>
                  <h3 className="mb-2 text-title-lg text-on-surface">{step.title}</h3>
                  <p className="text-body-md text-on-surface-variant">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Before / After Showcase */}
        <section className="bg-surface-container-low py-section">
          <div className="mx-auto grid max-w-marketing grid-cols-1 items-center gap-gutter-xl px-page-margin-mobile md:px-gutter-xl lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <p className="font-mono text-mono-sm uppercase tracking-wider text-primary">
                BEFORE & AFTER
              </p>
              <h2 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
                Clean edges, even on complex portraits
              </h2>
              <p className="text-body-md text-on-surface-variant">
                Drag or use keyboard arrow keys on the studio divider to inspect transparent PNG precision before downloading.
              </p>
              <Link
                to={isAuthenticated ? '/tools/background-remover' : '/login?redirect=%2Ftools%2Fbackground-remover'}
                className="inline-flex min-h-[44px] items-center gap-2 rounded bg-primary px-5 py-2.5 text-label-lg font-semibold text-on-primary hover:bg-on-primary-container"
              >
                Try Background Remover
                <MaterialIcon name="arrow_forward" size="text-[18px]" />
              </Link>
            </div>
            <div className="lg:col-span-7">
              <BeforeAfterSlider
                beforeSrc={portraitOriginalUrl}
                afterSrc={portraitCutoutUrl}
                beforeLabel="Before · Original"
                afterLabel="After · AI Cutout"
                initialPercent={50}
              />
            </div>
          </div>
        </section>

        {/* Pricing Section (No Yearly Toggle, Manual 30-Day Pro, Configurable Unpublished Price Notice) */}
        <section id="pricing" className="py-section">
          <div className="mx-auto max-w-5xl px-page-margin-mobile md:px-gutter-xl">
            <div className="mb-gutter-xl space-y-2 text-center">
              <p className="font-mono text-mono-sm uppercase tracking-wider text-primary">PLANS</p>
              <h2 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-lg">
                Simple plans that scale with your workflow
              </h2>
              <p className="text-body-md text-on-surface-variant">
                Start free with monthly credits or unlock a manual 30-day Pro studio pass.
              </p>
            </div>

            {plansState.loading ? (
              <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
                <Skeleton className="h-96 w-full rounded-xl" />
                <Skeleton className="h-96 w-full rounded-xl" />
              </div>
            ) : plansState.error ? (
              <ErrorAlert message={plansState.error} onRetry={loadPlans} />
            ) : (
              <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
                {freePlan && (
                  <div className="flex flex-col justify-between rounded-xl border border-outline-variant bg-surface-container p-gutter-xl">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-headline-sm text-on-surface">{freePlan.name}</h3>
                        <Badge>Starter</Badge>
                      </div>
                      <p className="font-mono text-headline-md text-on-surface tabular-nums">
                        ₹0 <span className="text-body-md text-on-surface-variant">/ month</span>
                      </p>
                      <p className="text-body-sm text-on-surface-variant">No credit card required</p>
                      <ul className="space-y-2.5 pt-2">
                        {freePlan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5 text-body-md text-on-surface-variant">
                            <MaterialIcon name="check" className="mt-0.5 text-primary" size="text-[18px]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      to={ctaPrimaryTarget}
                      className="mt-gutter-xl inline-flex min-h-[48px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-high px-6 font-semibold text-on-surface hover:border-outline"
                    >
                      Start Free
                    </Link>
                  </div>
                )}

                {proPlan && (
                  <div className="flex flex-col justify-between rounded-xl border-2 border-primary bg-surface-container p-gutter-xl">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-headline-sm text-on-surface">{proPlan.name}</h3>
                        <Badge tone="primary">RECOMMENDED</Badge>
                      </div>
                      <div>
                        <p className="font-mono text-headline-md text-primary tabular-nums">
                          {proPlan.priceLabel || 'Configurable'}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          {proPlan.durationDays || 30}-day manual renewal pass · Pricing confirmation pending
                        </p>
                      </div>
                      <ul className="space-y-2.5 pt-2">
                        {proPlan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5 text-body-md text-on-surface">
                            <MaterialIcon name="check_circle" filled className="mt-0.5 text-primary" size="text-[18px]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      to={upgradeTarget}
                      className="mt-gutter-xl inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-primary px-6 font-semibold text-on-primary hover:bg-on-primary-container"
                    >
                      <MaterialIcon name="bolt" size="text-[18px]" />
                      {checkoutEnabled ? 'Upgrade to Pro' : 'Pro Checkout Pending'}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="bg-surface-container-low py-section">
          <div className="mx-auto max-w-3xl px-page-margin-mobile md:px-gutter-xl">
            <div className="mb-gutter-xl space-y-2 text-center">
              <p className="font-mono text-mono-sm uppercase tracking-wider text-primary">FAQ</p>
              <h2 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-lg">
                Common questions
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, idx) => (
                <details
                  key={item.q}
                  open={idx === 0}
                  className="group rounded-xl border border-outline-variant bg-surface-container p-gutter-md"
                >
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 rounded py-1 text-title-md text-on-surface">
                    <span>{item.q}</span>
                    <MaterialIcon
                      name="expand_more"
                      className="shrink-0 text-on-surface-variant transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-3 border-t border-outline-variant pt-3 text-body-md text-on-surface-variant">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
