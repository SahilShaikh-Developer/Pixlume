import crypto from 'node:crypto';

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeFilename(rawName, fallback = 'image') {
  const base = String(rawName || fallback)
    .replace(/[\r\n\0"/\\<>|:*?]/g, '_')
    .trim()
    .slice(0, 180);
  return base || fallback;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

export function safeTimingEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function sanitizeClientIpHash(ip) {
  return ip ? sha256Hex(ip) : null;
}
