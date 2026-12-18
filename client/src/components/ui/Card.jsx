export function Card({ children, highlighted = false, className = '', as: Component = 'div', ...rest }) {
  return (
    <Component
      className={`rounded-xl bg-surface-container ${
        highlighted ? 'border-2 border-primary' : 'border border-outline-variant'
      } ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
}
