import { useEffect, useRef, useState } from 'react';
import { ALLOWED_UPLOAD_MIME_TYPES } from '../../config/constants.js';
import { useImageUpload } from '../../hooks/useImageUpload.js';
import { imageService } from '../../services/imageService.js';
import { formatBytes, formatDimensions } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { ErrorAlert } from '../ui/ErrorAlert.jsx';
import { MaterialIcon } from '../ui/MaterialIcon.jsx';
import { Skeleton } from '../ui/Skeleton.jsx';

export function ImageUploader({ onImageSelected, title = 'Choose or upload an image' }) {
  const [sourceTab, setSourceTab] = useState('upload'); // 'upload' | 'library'
  const [isDragging, setIsDragging] = useState(false);
  const [gallery, setGallery] = useState([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [galleryError, setGalleryError] = useState(null);
  const fileInputRef = useRef(null);

  const { uploadState, limits, uploadFile, cancelUpload, resetUpload, isUploading } = useImageUpload({
    onSuccess: (image) => {
      onImageSelected?.(image);
    },
  });

  useEffect(() => {
    if (sourceTab !== 'library') return;
    let active = true;
    setLoadingGallery(true);
    setGalleryError(null);
    imageService
      .getImages({ limit: 12, sort: 'newest' })
      .then((res) => {
        if (active) setGallery(res.images || []);
      })
      .catch((err) => {
        if (active) setGalleryError(err.message || 'Unable to load My Images.');
      })
      .finally(() => {
        if (active) setLoadingGallery(false);
      });
    return () => {
      active = false;
    };
  }, [sourceTab]);

  const handleFilePick = (file) => {
    if (!file) return;
    uploadFile(file);
  };

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container p-gutter-lg">
      <div className="mb-gutter-md flex flex-col justify-between gap-gutter-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-title-lg text-on-surface">{title}</h2>
          <p className="text-body-sm text-on-surface-variant">
            Client checks are preliminary; server verification is authoritative.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container-low p-1">
          <button
            type="button"
            onClick={() => setSourceTab('upload')}
            className={`min-h-[44px] rounded px-3.5 text-label-md transition-colors duration-state-change ${
              sourceTab === 'upload'
                ? 'bg-primary text-on-primary font-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('library')}
            className={`min-h-[44px] rounded px-3.5 text-label-md transition-colors duration-state-change ${
              sourceTab === 'library'
                ? 'bg-primary text-on-primary font-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Select from My Images
          </button>
        </div>
      </div>

      {sourceTab === 'upload' ? (
        <div className="space-y-gutter-md">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer?.files?.[0];
              handleFilePick(file);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-gutter-xl text-center transition-colors duration-state-change md:p-section ${
              isDragging
                ? 'border-primary bg-primary-container/20'
                : 'border-outline bg-surface-container-low hover:border-on-surface-variant'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_UPLOAD_MIME_TYPES.join(',')}
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              className="sr-only"
              aria-label="Browse image file"
            />

            <div
              role="button"
              tabIndex={0}
              aria-label="Drop image here or press Enter to browse files"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="flex cursor-pointer flex-col items-center rounded-lg px-4 py-2"
            >
              <div className="mb-gutter-md flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-high text-primary">
                <MaterialIcon name="cloud_upload" size="text-[28px]" />
              </div>

              <p className="text-title-lg text-on-surface">Drop your image here</p>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                Supported formats: JPG, JPEG, PNG, WebP · Max size {limits.maxUploadSizeMb} MB · Max{' '}
                {limits.maxUploadMegapixels} MP
              </p>
            </div>

            <div className="mt-gutter-md flex flex-wrap justify-center gap-3">
              <Button
                variant="primary"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
              >
                <MaterialIcon name="folder_open" />
                Browse Image
              </Button>
              {isUploading && (
                <Button variant="secondary" onClick={cancelUpload}>
                  Cancel Upload
                </Button>
              )}
            </div>
          </div>

          {(isUploading || uploadState.metadata) && (
            <div className="rounded-lg border border-outline-variant bg-surface-container-high p-gutter-md">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  {uploadState.previewUrl && (
                    <img
                      src={uploadState.previewUrl}
                      alt={uploadState.metadata?.filename || 'Upload preview'}
                      className="h-12 w-12 rounded border border-outline-variant object-cover"
                    />
                  )}
                  <div>
                    <p className="text-title-sm text-on-surface">
                      {uploadState.metadata?.filename || 'Preparing file...'}
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface-variant">
                      {uploadState.metadata
                        ? `${formatBytes(uploadState.metadata.bytes)} · ${formatDimensions(
                            uploadState.metadata.width,
                            uploadState.metadata.height
                          )}`
                        : 'Validating...'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-mono-md text-primary tabular-nums">
                  {uploadState.progress}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full bg-primary transition-all duration-state-change"
                  style={{ width: `${uploadState.progress}%` }}
                />
              </div>
            </div>
          )}

          {uploadState.error && (
            <ErrorAlert
              code={uploadState.error.code}
              message={uploadState.error.message}
              onRetry={() => {
                resetUpload();
                fileInputRef.current?.click();
              }}
              onDismiss={resetUpload}
            />
          )}
        </div>
      ) : (
        <div>
          {loadingGallery && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/3] w-full rounded-lg" />
              ))}
            </div>
          )}

          {galleryError && <ErrorAlert message={galleryError} />}

          {!loadingGallery && !galleryError && gallery.length === 0 && (
            <p className="py-8 text-center text-body-md text-on-surface-variant">
              No uploaded images found yet. Switch to Upload File to add your first image.
            </p>
          )}

          {!loadingGallery && gallery.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {gallery.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onImageSelected?.(item)}
                  className="group flex flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low text-left transition-colors duration-state-change hover:border-primary"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-surface-container-high checkerboard-bg">
                    <img
                      src={item.thumbnailUrl}
                      alt={item.originalFilename}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-title-sm text-on-surface">{item.originalFilename}</p>
                    <p className="font-mono text-mono-sm text-on-surface-variant">
                      {item.width}×{item.height} · {formatBytes(item.bytes)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
