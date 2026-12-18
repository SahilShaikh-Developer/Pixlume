import { Link } from 'react-router-dom';
import { MaterialIcon } from './MaterialIcon.jsx';
import { Button } from './Button.jsx';

export function ErrorAlert({
  code,
  message,
  onRetry,
  onDismiss,
  showUpgradeLink = false,
  className = '',
}) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={`flex flex-col gap-gutter-sm rounded-lg border border-error bg-error-container p-gutter-md text-on-error-container ${className}`.trim()}
    >
      <div className="flex items-start justify-between gap-gutter-sm">
        <div className="flex items-start gap-2.5">
          <MaterialIcon name="warning" className="mt-0.5 shrink-0 text-error" />
          <div className="space-y-1">
            <p className="text-body-md font-medium">{message}</p>
            {code && (
              <p className="font-mono text-mono-sm text-on-error-container/80">{code}</p>
            )}
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-on-error-container/80 hover:text-on-error-container"
          >
            <MaterialIcon name="close" size="text-[18px]" />
          </button>
        )}
      </div>

      {(onRetry || showUpgradeLink) && (
        <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
          {onRetry && (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <MaterialIcon name="refresh" size="text-[16px]" />
              Try Again
            </Button>
          )}
          {showUpgradeLink && (
            <Link
              to="/billing"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-label-md font-semibold text-on-primary hover:bg-on-primary-container"
            >
              <MaterialIcon name="bolt" size="text-[16px]" />
              Upgrade to Pro
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
