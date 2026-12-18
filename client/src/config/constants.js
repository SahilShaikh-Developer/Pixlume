export const ALLOWED_UPLOAD_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_UPLOAD_EXTENSIONS = Object.freeze(['.jpg', '.jpeg', '.png', '.webp']);

export const RESIZER_LIMITS = Object.freeze({
  MIN_DIM: 16,
  MAX_DIM: 8000,
  MAX_TOTAL_PIXELS: 25_000_000,
});

export const RESIZER_PRESETS = Object.freeze([
  { id: 'instagram_square', label: 'Instagram Post', width: 1080, height: 1080, aspect: '1:1' },
  { id: 'instagram_portrait', label: 'Instagram Portrait', width: 1080, height: 1350, aspect: '4:5' },
  { id: 'instagram_story', label: 'Instagram Story', width: 1080, height: 1920, aspect: '9:16' },
  { id: 'youtube_thumbnail', label: 'YouTube Thumbnail', width: 1280, height: 720, aspect: '16:9' },
  { id: 'hd', label: 'HD (1080p)', width: 1920, height: 1080, aspect: '16:9' },
  { id: 'custom', label: 'Custom Dimensions', width: null, height: null, aspect: 'Custom' },
]);

export const CROP_MODES = Object.freeze([
  { id: 'fit', label: 'Fit (Contain)', description: 'Preserves full image inside target box' },
  { id: 'fill', label: 'Fill (Smart Crop)', description: 'Fills target box cleanly from center' },
  { id: 'scale', label: 'Scale (Stretch)', description: 'Requires aspect lock disabled' },
  { id: 'pad', label: 'Pad (Letterbox)', description: 'Fits inside frame with padded margins' },
]);

export const COMPRESSION_PRESETS = Object.freeze([
  { id: 'high_quality', label: 'High Quality', quality: 85, badge: 'Minimal loss' },
  { id: 'balanced', label: 'Balanced', quality: 65, badge: 'Recommended' },
  { id: 'max_compression', label: 'Maximum Compression', quality: 40, badge: 'Smallest file' },
]);

export const DEFAULT_FILTER_VALUES = Object.freeze({
  grayscale: false,
  sepia: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  blur: 0,
  sharpen: 0,
  vignette: 0,
});

export const FILTER_SPECS = Object.freeze({
  grayscale: { label: 'Grayscale', type: 'toggle', defaultValue: false },
  sepia: { label: 'Sepia', type: 'range', min: 0, max: 100, step: 1, unit: '%', defaultValue: 0 },
  brightness: { label: 'Brightness', type: 'range', min: -99, max: 100, step: 1, unit: '', defaultValue: 0 },
  contrast: { label: 'Contrast', type: 'range', min: -100, max: 100, step: 1, unit: '', defaultValue: 0 },
  saturation: { label: 'Saturation', type: 'range', min: -100, max: 100, step: 1, unit: '', defaultValue: 0 },
  blur: { label: 'Blur', type: 'range', min: 0, max: 2000, step: 10, unit: '', defaultValue: 0 },
  sharpen: { label: 'Sharpen', type: 'range', min: 0, max: 2000, step: 10, unit: '', defaultValue: 0 },
  vignette: { label: 'Vignette', type: 'range', min: 0, max: 100, step: 1, unit: '%', defaultValue: 0 },
});

export const CONVERT_FORMAT_OPTIONS = Object.freeze([
  { id: 'jpg', label: 'JPG', ext: '.jpg', description: 'Universal compatibility for photos & web.' },
  { id: 'png', label: 'PNG', ext: '.png', description: 'Lossless compression with alpha transparency.' },
  { id: 'webp', label: 'WebP', ext: '.webp', description: 'Modern web format with smaller file size.' },
]);

export const PROCESSING_TYPE_LABELS = Object.freeze({
  upload: 'Uploaded',
  background_removal: 'BG Removed',
  resize: 'Resized',
  compress: 'Compressed',
  filter: 'Filtered',
  format_convert: 'Converted',
});

export const WORKSPACE_NAV_ITEMS = Object.freeze([
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', section: 'tools' },
  { to: '/tools/background-remover', label: 'Background Remover', icon: 'auto_fix_high', section: 'tools' },
  { to: '/tools/resizer', label: 'Image Resizer', icon: 'aspect_ratio', section: 'tools' },
  { to: '/tools/compressor', label: 'Image Compressor', icon: 'compress', section: 'tools' },
  { to: '/tools/filters', label: 'Image Filters', icon: 'tune', section: 'tools' },
  { to: '/tools/converter', label: 'Format Converter', icon: 'swap_horiz', section: 'tools' },
  { to: '/images', label: 'My Images', icon: 'photo_library', section: 'account' },
  { to: '/billing', label: 'Billing', icon: 'credit_card', section: 'account' },
  { to: '/settings', label: 'Settings', icon: 'settings', section: 'account' },
]);
