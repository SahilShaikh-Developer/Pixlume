const VARIANTS = {
  primary:
    'bg-primary text-on-primary hover:bg-on-primary-container active:scale-[0.99] font-semibold',
  secondary:
    'bg-surface-container-high text-on-surface border border-outline-variant hover:border-outline font-semibold',
  ghost:
    'bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high font-medium',
  danger:
    'bg-error-container text-on-error-container border border-error/50 hover:border-error font-semibold',
};

const SIZES = {
  sm: 'min-h-[44px] px-3 py-1.5 text-label-md rounded',
  md: 'min-h-[44px] px-4 py-2.5 text-label-lg rounded',
  lg: 'min-h-[48px] px-6 py-3 text-title-sm rounded-md',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  className = '',
  ...rest
}) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 transition-all duration-state-change disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`.trim()}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
}
