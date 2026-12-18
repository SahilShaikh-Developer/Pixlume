import { AppError } from '../utils/errors.js';

const PNG_MAGIC_HEX = '89504e47';

export function createClearBackdropService({ env, fetchImpl = fetch } = {}) {
  /**
   * Calls verified ClearBackdrop endpoint strictly server-side:
   * - POST https://clearbackdrop.com/api/v1/remove-background (no www)
   * - Header: X-API-Key
   * - Body: multipart/form-data with field name "image"
   * - Expects binary transparent PNG response; <= 15 MB provider cap;
   *   80/day & 40/hr quota shared across all requests using the same key.
   */
  async function removeBackgroundFromUrl({ sourceUrl, filename = 'source.png' }) {
    const startMs = Date.now();

    let sourceResponse;
    try {
      sourceResponse = await fetchImpl(sourceUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.min(15000, env.CLEARBACKDROP_TIMEOUT_MS)),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new AppError(504, 'AI_PROVIDER_TIMEOUT', 'Timed out fetching source image for AI processing.');
      }
      throw new AppError(502, 'CLOUDINARY_ERROR', 'Unable to fetch source image for AI background removal.');
    }

    if (!sourceResponse.ok) {
      throw new AppError(502, 'CLOUDINARY_ERROR', 'Failed retrieving source image from storage.');
    }

    const inputBuffer = Buffer.from(await sourceResponse.arrayBuffer());
    if (inputBuffer.byteLength === 0 || inputBuffer.byteLength > env.clearBackdropMaxInputBytes) {
      throw new AppError(
        413,
        'FILE_TOO_LARGE',
        `Prepared input (${inputBuffer.byteLength} bytes) exceeds ClearBackdrop ${env.CLEARBACKDROP_MAX_INPUT_MB} MB limit.`
      );
    }

    const formData = new FormData();
    formData.append('image', new Blob([inputBuffer], { type: 'image/png' }), filename);

    let providerRes;
    try {
      providerRes = await fetchImpl(env.CLEARBACKDROP_API_URL, {
        method: 'POST',
        headers: {
          'X-API-Key': env.CLEARBACKDROP_API_KEY,
        },
        body: formData,
        signal: AbortSignal.timeout(env.CLEARBACKDROP_TIMEOUT_MS),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new AppError(504, 'AI_PROVIDER_TIMEOUT', 'ClearBackdrop request timed out. Credit has been refunded.');
      }
      throw new AppError(502, 'AI_PROVIDER_ERROR', 'Failed contacting ClearBackdrop AI service.');
    }

    if (providerRes.status === 429) {
      throw new AppError(
        429,
        'AI_PROVIDER_RATE_LIMIT',
        'ClearBackdrop shared API rate limit reached (40/hour or 80/day). Credit has been refunded.'
      );
    }

    if (!providerRes.ok) {
      throw new AppError(
        502,
        'AI_PROVIDER_ERROR',
        `ClearBackdrop returned status ${providerRes.status}. Credit has been refunded.`
      );
    }

    const outputBuffer = Buffer.from(await providerRes.arrayBuffer());
    const contentType = String(providerRes.headers?.get?.('content-type') || '').toLowerCase();
    const isPngMagic =
      outputBuffer.byteLength >= 8 && outputBuffer.subarray(0, 4).toString('hex') === PNG_MAGIC_HEX;

    if (!isPngMagic && !contentType.includes('image/png')) {
      throw new AppError(
        502,
        'AI_PROVIDER_ERROR',
        'ClearBackdrop did not return a valid binary PNG cutout. Credit has been refunded.'
      );
    }

    return {
      outputBuffer,
      latencyMs: Date.now() - startMs,
    };
  }

  return { removeBackgroundFromUrl };
}
