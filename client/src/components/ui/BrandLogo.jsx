export function BrandLogo({ showWordmark = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <span className="inline-flex h-8 w-8 items-center justify-center rounded bg-primary text-on-primary">
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
          <path d="M4 5a2 2 0 0 1 2-2h6l2 2h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Zm8 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" />
        </svg>
      </span>
      {showWordmark && (
        <span className="text-title-lg font-bold tracking-tight text-on-surface">Pixlume</span>
      )}
    </span>
  );
}
