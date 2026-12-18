import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { CardGridSkeleton, Skeleton } from '../../components/ui/Skeleton.jsx';
import { PROCESSING_TYPE_LABELS } from '../../config/constants.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { imageService } from '../../services/imageService.js';
import { userService } from '../../services/userService.js';
import {
  formatBytes,
  formatDate,
  formatRelativeTime,
  triggerFileDownload,
} from '../../utils/formatters.js';

const QUICK_TOOLS = [
  {
    title: 'Background Remover',
    desc: 'Isolate crisp transparent PNG cutouts with AI.',
    cta: 'Launch Tool',
    icon: 'auto_fix_high',
    to: '/tools/background-remover',
  },
  {
    title: 'Image Resizer',
    desc: 'Social presets, HD 1080p & smart crop modes.',
    cta: 'Open Resizer',
    icon: 'aspect_ratio',
    to: '/tools/resizer',
  },
  {
    title: 'Image Compressor',
    desc: 'Shrink image weight with live byte savings.',
    cta: 'Compress',
    icon: 'compress',
    to: '/tools/compressor',
  },
  {
    title: 'Image Filters',
    desc: 'Adjust brightness, contrast, blur & 5 more.',
    cta: 'Apply Filters',
    icon: 'tune',
    to: '/tools/filters',
  },
  {
    title: 'Format Converter',
    desc: 'Convert seamlessly between JPG, PNG & WebP.',
    cta: 'Convert',
    icon: 'swap_horiz',
    to: '/tools/converter',
  },
];

export function DashboardPage() {
  const { user, updateCredits, updateSubscription } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [state, setState] = useState({ loading: true, error: null, summary: null });

  const loadSummary = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    userService
      .getDashboardSummary()
      .then((summary) => {
        setState({ loading: false, error: null, summary });
        if (summary?.credits) updateCredits(summary.credits);
        if (summary?.subscription) updateSubscription(summary.subscription);
      })
      .catch((err) => {
        setState({ loading: false, error: err.message || 'Unable to load dashboard.', summary: null });
      });
  }, [updateCredits, updateSubscription]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleQuickDownload = async (img) => {
    try {
      const info = await imageService.getDownloadInfo(img.id);
      triggerFileDownload(info.downloadUrl, info.filename);
      showToast({ title: 'Download started', message: info.filename });
    } catch (err) {
      showToast({ title: 'Download failed', message: err.message, tone: 'error' });
    }
  };

  const summary = state.summary;
  const avail = summary?.credits?.availableCredits ?? 0;
  const allowance = summary?.credits?.monthlyAllowance ?? 5;
  const pct = allowance > 0 ? Math.min(100, Math.round((avail / allowance) * 100)) : 0;
  const isPro = summary?.subscription?.planCode === 'pro' && summary?.subscription?.status === 'active';
  const firstName = (summary?.user?.displayName || user?.displayName || 'Creator').split(' ')[0];

  return (
    <AppShell title="Dashboard">
      {/* Welcome Row */}
      <div className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
            Welcome back, {firstName}!
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Ready to create studio-grade visuals in your workspace?
          </p>
        </div>

        <Link
          to="/tools/background-remover"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded bg-primary px-5 py-2.5 text-label-lg font-semibold text-on-primary transition-colors duration-state-change hover:bg-on-primary-container"
        >
          <MaterialIcon name="add_photo_alternate" size="text-[20px]" />
          New Image Edit
        </Link>
      </div>

      {state.error && <ErrorAlert message={state.error} onRetry={loadSummary} />}

      {state.loading ? (
        <div className="space-y-gutter-lg">
          <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </div>
          <CardGridSkeleton count={4} columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
        </div>
      ) : (
        summary && (
          <>
            {/* Key Metrics Row (no 500 MB quota string) */}
            <section
              aria-label="Workspace metrics"
              className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4"
            >
              <Card className="p-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface-variant">Available Credits</span>
                  <MaterialIcon name="toll" className="text-primary" />
                </div>
                <p className="mt-2 font-mono text-headline-md text-on-surface tabular-nums">
                  {avail} <span className="text-body-md text-on-surface-variant">/ {allowance}</span>
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
                {avail <= 1 && (
                  <p className="mt-2 text-body-sm text-error">
                    Low credits — renew or upgrade on Billing.
                  </p>
                )}
              </Card>

              <Card className="p-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface-variant">Images Processed</span>
                  <MaterialIcon name="image" className="text-primary" />
                </div>
                <p className="mt-2 font-mono text-headline-md text-on-surface tabular-nums">
                  {summary.stats?.totalEditsCount ?? 0}
                </p>
                <p className="mt-2 text-body-sm text-on-surface-variant">
                  {summary.stats?.totalUploadsCount ?? 0} uploads · {summary.stats?.totalBgRemovalsCount ?? 0} AI cutouts
                </p>
              </Card>

              <Card className="p-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface-variant">Actual Storage Used</span>
                  <MaterialIcon name="hard_drive" className="text-primary" />
                </div>
                <p className="mt-2 font-mono text-headline-md text-on-surface tabular-nums">
                  {formatBytes(summary.stats?.storageUsedBytes ?? 0)}
                </p>
                <p className="mt-2 text-body-sm text-on-surface-variant">
                  Across active originals & saved exports
                </p>
              </Card>

              <Card className="p-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-on-surface-variant">Subscription</span>
                  <Badge tone={isPro ? 'primary' : 'neutral'}>{isPro ? 'PRO' : 'FREE'}</Badge>
                </div>
                <p className="mt-2 text-title-lg text-on-surface">
                  {isPro ? 'Pro 30-Day Pass' : 'Free Starter'}
                </p>
                <p className="mt-2 text-body-sm text-on-surface-variant">
                  {isPro
                    ? `Active until ${formatDate(summary.subscription.currentPeriodEnd)}`
                    : 'Manual 30-day Pro available'}
                </p>
                <Link
                  to="/billing"
                  className="mt-2 inline-flex items-center gap-1 text-label-md text-primary hover:underline"
                >
                  {isPro ? 'Manage billing' : 'Upgrade to Pro'}
                  <MaterialIcon name="arrow_forward" size="text-[16px]" />
                </Link>
              </Card>
            </section>

            {/* Quick Tool Launchers */}
            <section className="space-y-gutter-md">
              <h2 className="text-title-lg text-on-surface">What would you like to create?</h2>
              <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {QUICK_TOOLS.map((tool) => (
                  <Link
                    key={tool.to}
                    to={tool.to}
                    className="group flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container p-gutter-md transition-colors duration-state-change hover:border-primary"
                  >
                    <div className="space-y-2">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container-high text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors duration-state-change">
                        <MaterialIcon name={tool.icon} />
                      </div>
                      <h3 className="text-title-sm text-on-surface">{tool.title}</h3>
                      <p className="text-body-sm text-on-surface-variant">{tool.desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-label-md text-primary">
                      {tool.cta}
                      <MaterialIcon name="arrow_forward" size="text-[16px]" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* Recent Images */}
            <section className="space-y-gutter-md">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-title-lg text-on-surface">Recent Images</h2>
                <Link
                  to="/images"
                  className="inline-flex items-center gap-1 text-label-md text-primary hover:underline"
                >
                  View all in My Images
                  <MaterialIcon name="arrow_forward" size="text-[16px]" />
                </Link>
              </div>

              {summary.recentImages?.length === 0 ? (
                <EmptyState
                  icon="photo_library"
                  title="No images yet"
                  description="Upload your first photo or remove a background to populate your studio library."
                  actionLabel="Open Background Remover"
                  onAction={() => navigate('/tools/background-remover')}
                />
              ) : (
                <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 lg:grid-cols-4">
                  {summary.recentImages.slice(0, 4).map((img) => (
                    <Card key={img.id} className="overflow-hidden">
                      <Link
                        to={`/tools/background-remover?imageId=${img.id}`}
                        className="block aspect-[4/3] w-full overflow-hidden bg-surface-container-high checkerboard-bg"
                      >
                        <img
                          src={img.thumbnailUrl}
                          alt={img.originalFilename}
                          className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.03]"
                        />
                      </Link>
                      <div className="space-y-2 p-gutter-md">
                        <div className="flex items-center justify-between gap-2">
                          <Badge>{PROCESSING_TYPE_LABELS[img.processingType] || img.processingType}</Badge>
                          <span className="text-body-sm text-on-surface-variant">
                            {formatRelativeTime(img.createdAt)}
                          </span>
                        </div>
                        <p className="truncate text-title-sm text-on-surface">{img.originalFilename}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatBytes(img.bytes)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickDownload(img)}
                            aria-label={`Download ${img.originalFilename}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary"
                          >
                            <MaterialIcon name="download" size="text-[18px]" />
                          </button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </>
        )
      )}
    </AppShell>
  );
}
