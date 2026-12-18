export function MaterialIcon({ name, filled = false, className = '', size = 'text-[20px]' }) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined ${filled ? 'icon-filled' : ''} ${size} ${className}`.trim()}
    >
      {name}
    </span>
  );
}
