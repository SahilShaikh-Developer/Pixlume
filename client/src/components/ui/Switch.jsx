export function Switch({ id, checked, onChange, label, description, disabled = false }) {
  return (
    <div className="flex items-center justify-between gap-3">
      {(label || description) && (
        <label htmlFor={id} className="cursor-pointer select-none">
          {label && <span className="block text-title-sm text-on-surface">{label}</span>}
          {description && <span className="block text-body-sm text-on-surface-variant">{description}</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-1 disabled:opacity-50"
      >
        <span
          className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors duration-state-change ${
            checked
              ? 'border-primary bg-primary'
              : 'border-outline bg-surface-container-highest'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full transition-transform duration-state-change ${
              checked ? 'translate-x-6 bg-on-primary' : 'translate-x-1 bg-on-surface-variant'
            }`}
          />
        </span>
      </button>
    </div>
  );
}
