export function Input({
  id,
  label,
  error,
  helperText,
  readOnly = false,
  className = '',
  inputClassName = '',
  ...rest
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`.trim()}>
      {label && (
        <label htmlFor={id} className="text-label-md text-on-surface-variant">
          {label}
        </label>
      )}
      <input
        id={id}
        readOnly={readOnly}
        aria-invalid={Boolean(error)}
        className={`min-h-[44px] w-full rounded border px-3 py-2 text-body-md transition-colors duration-state-change ${
          readOnly
            ? 'cursor-not-allowed border-outline-variant bg-surface-container-low text-on-surface-variant'
            : error
              ? 'border-error bg-surface-container-high text-on-surface'
              : 'border-outline-variant bg-surface-container-high text-on-surface hover:border-outline focus:border-primary'
        } ${inputClassName}`.trim()}
        {...rest}
      />
      {error && (
        <p role="alert" className="text-body-sm text-error">
          {error}
        </p>
      )}
      {!error && helperText && <p className="text-body-sm text-on-surface-variant">{helperText}</p>}
    </div>
  );
}
