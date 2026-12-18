const BADGE_STYLES = {
  primary: 'bg-primary text-on-primary font-semibold',
  container: 'bg-primary-container text-on-primary-container border border-primary/30 font-semibold',
  neutral: 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
  success: 'bg-primary-container text-primary border border-primary/40',
  error: 'bg-error-container text-on-error-container border border-error/40',
};

export function Badge({ children, tone = 'neutral', mono = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label-sm ${
        mono ? 'font-mono tabular-nums' : ''
      } ${BADGE_STYLES[tone] || BADGE_STYLES.neutral} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
