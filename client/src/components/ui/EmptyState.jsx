import { MaterialIcon } from './MaterialIcon.jsx';
import { Button } from './Button.jsx';

export function EmptyState({
  icon = 'photo_library',
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-outline bg-surface-container p-gutter-xl text-center ${className}`.trim()}
    >
      <div className="mb-gutter-md flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-high text-primary">
        <MaterialIcon name={icon} size="text-[28px]" />
      </div>
      <h3 className="mb-1 text-title-lg text-on-surface">{title}</h3>
      {description && <p className="mb-gutter-md max-w-md text-body-md text-on-surface-variant">{description}</p>}
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
