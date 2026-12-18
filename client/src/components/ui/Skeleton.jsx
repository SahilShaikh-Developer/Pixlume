export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-surface-container-highest ${className}`.trim()}
    />
  );
}

export function CardGridSkeleton({ count = 6, columns = 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3' }) {
  return (
    <div className={`grid ${columns} gap-gutter-lg`} aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-outline-variant bg-surface-container p-gutter-md flex flex-col gap-gutter-sm"
        >
          <Skeleton className="aspect-[4/3] w-full rounded-lg" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}
