export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatDimensions(width, height) {
  if (!width || !height) return '—';
  return `${width} × ${height} px`;
}

export function formatCurrencyPaise(paise, currency = 'INR') {
  if (!Number.isFinite(paise)) return '—';
  const major = paise / 100;
  if (currency === 'INR') {
    return `₹${Number.isInteger(major) ? major : major.toFixed(2)}`;
  }
  return `${currency} ${major.toFixed(2)}`;
}

export function formatDate(isoString) {
  if (!isoString) return 'No expiry';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'Just now';
  const ms = Date.now() - new Date(isoString).getTime();
  if (Number.isNaN(ms) || ms < 60_000) return 'Just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return formatDate(isoString);
}

/**
 * Computes CSS preview filter string approximating Cloudinary transformation filters
 * for responsive visual feedback before backend materialization.
 */
export function buildFilterCssString(filters = {}) {
  const parts = [];
  if (filters.grayscale) parts.push('grayscale(100%)');
  if (filters.sepia > 0) parts.push(`sepia(${filters.sepia}%)`);
  if (filters.brightness && filters.brightness !== 0) {
    const pct = Math.max(10, 100 + filters.brightness);
    parts.push(`brightness(${pct}%)`);
  }
  if (filters.contrast && filters.contrast !== 0) {
    const pct = Math.max(10, 100 + filters.contrast);
    parts.push(`contrast(${pct}%)`);
  }
  if (filters.saturation && filters.saturation !== 0) {
    const pct = Math.max(0, 100 + filters.saturation);
    parts.push(`saturate(${pct}%)`);
  }
  if (filters.blur > 0) {
    const px = Math.min(20, (filters.blur / 100).toFixed(1));
    parts.push(`blur(${px}px)`);
  }
  if (filters.sharpen > 0 && (!filters.contrast || filters.contrast === 0)) {
    const crisp = 100 + Math.min(35, Math.round(filters.sharpen / 50));
    parts.push(`contrast(${crisp}%)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function triggerFileDownload(url, filename = 'pixlume-image.png') {
  if (!url || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
