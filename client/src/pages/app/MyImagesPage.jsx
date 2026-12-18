import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmModal } from '../../components/ui/ConfirmModal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { CardGridSkeleton } from '../../components/ui/Skeleton.jsx';
import { PROCESSING_TYPE_LABELS } from '../../config/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { imageService } from '../../services/imageService.js';
import {
  formatBytes,
  formatDimensions,
  formatRelativeTime,
  triggerFileDownload,
} from '../../utils/formatters.js';

const FILTER_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'upload', label: 'Uploads' },
  { id: 'background_removal', label: 'BG Removed' },
  { id: 'resize', label: 'Resized' },
  { id: 'compress', label: 'Compressed' },
  { id: 'filter', label: 'Filtered' },
  { id: 'format_convert', label: 'Converted' },
];

export function MyImagesPage() {
  const { showToast } = useToast();

  const [processingType, setProcessingType] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(searchInput, 250);

  const [state, setState] = useState({
    loading: true,
    error: null,
    images: [],
    meta: { page: 1, limit: 9, totalItems: 0, totalPages: 1, storageUsedBytes: 0 },
  });

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchImages = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    imageService
      .getImages({
        page,
        limit: 9,
        processingType,
        search: debouncedSearch || undefined,
        sort,
      })
      .then((res) => {
        setState({
          loading: false,
          error: null,
          images: res.images,
          meta: res.meta,
        });
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Unable to load My Images.',
        }));
      });
  }, [page, processingType, debouncedSearch, sort]);

  useEffect(() => {
    fetchImages();
  }, [fetchImages]);

  const handleDownload = async (img) => {
    try {
      const info = await imageService.getDownloadInfo(img.id);
      triggerFileDownload(info.downloadUrl, info.filename);
      showToast({ title: 'Download started', message: info.filename });
    } catch (err) {
      showToast({ title: 'Download failed', message: err.message, tone: 'error' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await imageService.deleteImage(deleteTarget.id);
      showToast({
        title: 'Image deleted',
        message: `${deleteTarget.originalFilename} removed cleanly.`,
      });
      setDeleteTarget(null);
      fetchImages();
    } catch (err) {
      showToast({ title: 'Delete failed', message: err.message, tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell title="My Images">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
            My Images
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Browse, download, re-edit, and manage your studio assets.
          </p>
        </div>

        <Button variant="primary" onClick={() => setUploadModalOpen(true)}>
          <MaterialIcon name="cloud_upload" />
          Upload Image
        </Button>
      </div>

      {/* Filter Chips, In-Page Search (CNF-07), Sort & Actual Storage Display (CNF-06) */}
      <div className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-md">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="relative flex-1 md:max-w-sm">
            <MaterialIcon
              name="search"
              size="text-[18px]"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
            <input
              type="search"
              aria-label="Search images by filename"
              placeholder="Search My Images..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] w-full rounded border border-outline-variant bg-surface-container-high pl-10 pr-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-high px-3.5 py-1.5">
              <MaterialIcon name="hard_drive" className="text-primary" size="text-[18px]" />
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {formatBytes(state.meta.storageUsedBytes ?? 0)} stored
              </span>
            </div>

            <select
              aria-label="Sort images"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] rounded border border-outline-variant bg-surface-container-high px-3 text-body-sm text-on-surface"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="largest">Largest File</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter images by category">
          {FILTER_CHIPS.map((chip) => {
            const active = processingType === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setProcessingType(chip.id);
                  setPage(1);
                }}
                className={`min-h-[44px] rounded-full px-3.5 py-1 text-label-md transition-colors duration-state-change ${
                  active
                    ? 'bg-primary text-on-primary font-semibold'
                    : 'border border-outline-variant bg-surface-container-high text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {state.error && <ErrorAlert message={state.error} onRetry={fetchImages} />}

      {state.loading ? (
        <CardGridSkeleton count={6} />
      ) : state.images.length === 0 ? (
        <EmptyState
          icon="photo_library"
          title="No matching images found"
          description={
            searchInput || processingType !== 'all'
              ? 'Try clearing your active search query or switching back to All categories.'
              : 'Upload your first image to build your Pixlume library.'
          }
          actionLabel={searchInput || processingType !== 'all' ? 'Reset Filters' : 'Upload Image'}
          onAction={() => {
            if (searchInput || processingType !== 'all') {
              setSearchInput('');
              setProcessingType('all');
            } else {
              setUploadModalOpen(true);
            }
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2 xl:grid-cols-3">
            {state.images.map((img) => (
              <Card key={img.id} className="flex flex-col overflow-hidden">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-container-high checkerboard-bg">
                  <img
                    src={img.thumbnailUrl}
                    alt={img.originalFilename}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-3 top-3">
                    <Badge tone={img.processingType === 'background_removal' ? 'success' : 'neutral'}>
                      {PROCESSING_TYPE_LABELS[img.processingType] || img.processingType}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-gutter-md">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate text-title-sm text-on-surface" title={img.originalFilename}>
                        {img.originalFilename}
                      </h2>
                      <span className="shrink-0 text-body-sm text-on-surface-variant">
                        {formatRelativeTime(img.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {formatDimensions(img.width, img.height)} · {formatBytes(img.bytes)}
                    </p>
                  </div>

                  {/* Quick Re-Edit Links */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-outline-variant pt-2.5 text-label-sm">
                    <span className="mr-1 text-on-surface-variant">Edit:</span>
                    <Link
                      to={`/tools/background-remover?imageId=${img.id}`}
                      className="inline-flex min-h-[44px] items-center rounded border border-outline-variant px-2.5 text-on-surface hover:border-primary hover:text-primary"
                    >
                      BG Remover
                    </Link>
                    <Link
                      to={`/tools/resizer?imageId=${img.id}`}
                      className="inline-flex min-h-[44px] items-center rounded border border-outline-variant px-2.5 text-on-surface hover:border-primary hover:text-primary"
                    >
                      Resize
                    </Link>
                    <Link
                      to={`/tools/filters?imageId=${img.id}`}
                      className="inline-flex min-h-[44px] items-center rounded border border-outline-variant px-2.5 text-on-surface hover:border-primary hover:text-primary"
                    >
                      Filters
                    </Link>
                    <Link
                      to={`/tools/converter?imageId=${img.id}`}
                      className="inline-flex min-h-[44px] items-center rounded border border-outline-variant px-2.5 text-on-surface hover:border-primary hover:text-primary"
                    >
                      Convert
                    </Link>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => handleDownload(img)}
                    >
                      <MaterialIcon name="download" size="text-[16px]" />
                      Download
                    </Button>
                    <button
                      type="button"
                      aria-label={`Delete ${img.originalFilename}`}
                      onClick={() => setDeleteTarget(img)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded border border-outline-variant text-error hover:border-error hover:bg-error-container"
                    >
                      <MaterialIcon name="delete" size="text-[18px]" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {state.meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-outline-variant pt-gutter-md">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                Page {state.meta.page} of {state.meta.totalPages} ({state.meta.totalItems} items)
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= state.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      {/* Upload Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Upload Image to Studio"
        maxWidth="max-w-2xl"
      >
        <ImageUploader
          title="Drag & drop or browse"
          onImageSelected={() => {
            setUploadModalOpen(false);
            fetchImages();
            showToast({ title: 'Image uploaded', message: 'Added cleanly to My Images.' });
          }}
        />
      </Modal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Image Permanently?"
        description={`"${deleteTarget?.originalFilename}" will be deleted from your library and Cloudinary storage.`}
        confirmLabel="Delete Image"
        tone="danger"
        loading={deleting}
      />
    </AppShell>
  );
}
