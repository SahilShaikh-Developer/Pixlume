import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { defaultReadImageDimensions, useImageUpload } from '../hooks/useImageUpload.js';
import { imageService } from '../services/imageService.js';

function makeMockFile(name, type, sizeBytes) {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('useImageUpload Preliminary Validation, Revocation & Cancel', () => {
  it('rejects unsupported MIME types cleanly without calling upload signature API', async () => {
    const sigSpy = vi.spyOn(imageService, 'requestUploadSignature');
    const { result } = renderHook(() =>
      useImageUpload({ readDimensions: async () => ({ width: 1000, height: 1000 }) })
    );

    const file = makeMockFile('vector.svg', 'image/svg+xml', 1024);
    await act(async () => {
      await result.current.uploadFile(file);
    });

    expect(result.current.uploadState.status).toBe('error');
    expect(result.current.uploadState.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(sigSpy).not.toHaveBeenCalled();
  });

  it('rejects files larger than configurable 10 MB limit', async () => {
    const sigSpy = vi.spyOn(imageService, 'requestUploadSignature');
    const { result } = renderHook(() =>
      useImageUpload({ readDimensions: async () => ({ width: 1200, height: 900 }) })
    );

    const file = makeMockFile('huge.png', 'image/png', 11 * 1024 * 1024);
    await act(async () => {
      await result.current.uploadFile(file);
    });

    expect(result.current.uploadState.status).toBe('error');
    expect(result.current.uploadState.error.code).toBe('FILE_TOO_LARGE');
    expect(sigSpy).not.toHaveBeenCalled();
  });

  it('rejects images exceeding 25 MP pixel area (e.g. 6000x5000 = 30 MP)', async () => {
    const sigSpy = vi.spyOn(imageService, 'requestUploadSignature');
    const { result } = renderHook(() =>
      useImageUpload({ readDimensions: async () => ({ width: 6000, height: 5000 }) })
    );

    const file = makeMockFile('ultra-res.jpg', 'image/jpeg', 2 * 1024 * 1024);
    await act(async () => {
      await result.current.uploadFile(file);
    });

    expect(result.current.uploadState.status).toBe('error');
    expect(result.current.uploadState.error.code).toBe('IMAGE_RESOLUTION_EXCEEDED');
    expect(sigSpy).not.toHaveBeenCalled();
  });

  it('revokes object URL in defaultReadImageDimensions after reading dimensions', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const createSpy = vi.fn(() => 'blob:test-dim-url');
    const revokeSpy = vi.fn();
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;

    const OriginalImage = global.Image;
    global.Image = class {
      set src(_val) {
        this.naturalWidth = 1280;
        this.naturalHeight = 720;
        setTimeout(() => this.onload?.(), 0);
      }
    };

    try {
      const dims = await defaultReadImageDimensions(makeMockFile('photo.jpg', 'image/jpeg', 5000));
      expect(dims).toEqual({ width: 1280, height: 720 });
      expect(revokeSpy).toHaveBeenCalledWith('blob:test-dim-url');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      global.Image = OriginalImage;
    }
  });

  it('cancels an in-flight upload cleanly with AbortController', async () => {
    vi.spyOn(imageService, 'requestUploadSignature').mockResolvedValue({
      uploadUrl: 'mock-cloudinary://upload/test',
      publicId: 'pixlume/development/users/u1/originals/test',
      maxFileSizeBytes: 10 * 1024 * 1024,
      maxPixels: 25_000_000,
    });

    vi.spyOn(imageService, 'uploadToCloudinary').mockImplementation(
      (_file, _sig, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' }));
          });
        })
    );

    const { result } = renderHook(() =>
      useImageUpload({ readDimensions: async () => ({ width: 1200, height: 900 }) })
    );

    const file = makeMockFile('cancel-me.png', 'image/png', 512_000);
    let uploadPromise;
    await act(async () => {
      uploadPromise = result.current.uploadFile(file);
      await new Promise((r) => setTimeout(r, 15));
      result.current.cancelUpload();
      await uploadPromise;
    });

    expect(result.current.uploadState.status).toBe('canceled');
    expect(result.current.uploadState.error.code).toBe('UPLOAD_CANCELED');
  });
});
