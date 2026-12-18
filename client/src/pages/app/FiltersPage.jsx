import { useEffect, useState } from 'react';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { ToolWorkspaceHeader } from '../../components/editor/ToolWorkspaceHeader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Switch } from '../../components/ui/Switch.jsx';
import { DEFAULT_FILTER_VALUES, FILTER_SPECS } from '../../config/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { useWorkspaceImage } from '../../hooks/useWorkspaceImage.js';
import { imageService } from '../../services/imageService.js';
import { transformService } from '../../services/transformService.js';
import { buildFilterCssString, triggerFileDownload } from '../../utils/formatters.js';

export function FiltersPage() {
  const { showToast } = useToast();
  const {
    activeImage,
    loadingImage,
    loadError,
    showPicker,
    setShowPicker,
    selectImage,
    reloadImage,
  } = useWorkspaceImage();

  const [filters, setFilters] = useState({ ...DEFAULT_FILTER_VALUES });
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);

  const hasAnyActiveFilter = Object.entries(DEFAULT_FILTER_VALUES).some(
    ([key, defVal]) => filters[key] !== defVal
  );

  const debouncedFilters = useDebouncedValue(filters, 300);

  useEffect(() => {
    if (!activeImage) return;
    let active = true;
    const controller = new AbortController();
    transformService
      .filters(
        {
          imageId: activeImage.id,
          action: 'preview',
          filters: debouncedFilters,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (active) {
          setPreviewUrl(res.previewUrl);
          setApiError(null);
        }
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError') return;
        if (active) setApiError(err.message);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeImage, debouncedFilters]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetSingleFilter = (key) => {
    setFilters((prev) => ({ ...prev, [key]: DEFAULT_FILTER_VALUES[key] }));
  };

  const resetAllFilters = () => {
    setFilters({ ...DEFAULT_FILTER_VALUES });
    setApiError(null);
  };

  const handleSaveAndDownload = async () => {
    if (!activeImage) return;
    setSaving(true);
    setApiError(null);
    try {
      const res = await transformService.filters({
        imageId: activeImage.id,
        action: 'save',
        filters,
      });
      const dl = await imageService.getDownloadInfo(res.processedImage.id);
      triggerFileDownload(dl.downloadUrl, dl.filename);
      showToast({
        title: 'Filtered image saved & downloaded',
        message: dl.filename,
      });
    } catch (err) {
      setApiError(err.message || 'Unable to save filtered image.');
    } finally {
      setSaving(false);
    }
  };

  const cssFilter = holdOriginal ? 'none' : buildFilterCssString(filters);
  const vignetteStrength = !holdOriginal && filters.vignette > 0 ? Math.min(0.85, filters.vignette / 115) : 0;

  return (
    <AppShell title="Image Filters">
      <ToolWorkspaceHeader
        title="Image Filters"
        subtitle="Fine-tune all 8 studio adjustments with per-filter resets and one-click Save & Download."
        onChangeImage={() => setShowPicker((prev) => !prev)}
        changeImageLabel={showPicker ? 'Back to Canvas' : 'Change Image'}
        extraActions={
          activeImage &&
          !showPicker && (
            <Button
              variant="secondary"
              onMouseDown={() => setHoldOriginal(true)}
              onMouseUp={() => setHoldOriginal(false)}
              onMouseLeave={() => setHoldOriginal(false)}
              onTouchStart={() => setHoldOriginal(true)}
              onTouchEnd={() => setHoldOriginal(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') setHoldOriginal(true);
              }}
              onKeyUp={() => setHoldOriginal(false)}
            >
              <MaterialIcon name="compare" />
              Hold for Original
            </Button>
          )
        }
      />

      {loadingImage && <Skeleton className="h-[460px] w-full rounded-xl" />}
      {loadError && <ErrorAlert message={loadError} onRetry={reloadImage} />}

      {!loadingImage && (showPicker || !activeImage) && (
        <ImageUploader
          title="Select or upload an image for filters"
          onImageSelected={(img) => {
            selectImage(img);
            resetAllFilters();
          }}
        />
      )}

      {!loadingImage && !showPicker && activeImage && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          {/* Preview Canvas */}
          <section className="space-y-gutter-sm rounded-xl border border-outline-variant bg-surface-container p-gutter-md xl:col-span-8">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <span className="text-title-sm text-on-surface">{activeImage.originalFilename}</span>
              <span className="font-mono text-mono-sm text-primary">
                {holdOriginal ? 'Showing Original' : 'Live Preview'}
              </span>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low">
              <img
                src={previewUrl || activeImage.secureUrl}
                alt={activeImage.originalFilename}
                style={{ filter: cssFilter }}
                className="h-full w-full object-contain transition-[filter] duration-150"
              />
              {vignetteStrength > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(circle, transparent 42%, rgba(0, 0, 0, ${vignetteStrength}) 100%)`,
                  }}
                />
              )}
            </div>
          </section>

          {/* 8 Filter Controls Panel */}
          <aside className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-lg xl:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-title-lg text-on-surface">Adjustments</h2>
              <button
                type="button"
                disabled={!hasAnyActiveFilter}
                onClick={resetAllFilters}
                className="inline-flex min-h-[44px] items-center gap-1 rounded px-2.5 py-1 text-label-md text-primary hover:bg-surface-container-high disabled:opacity-40"
              >
                <MaterialIcon name="restart_alt" size="text-[16px]" />
                Reset All
              </button>
            </div>

            <div className="space-y-4">
              {Object.entries(FILTER_SPECS).map(([key, spec]) => {
                const isModified = filters[key] !== spec.defaultValue;
                if (spec.type === 'toggle') {
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low p-3"
                    >
                      <Switch
                        id={`filter-${key}`}
                        label={spec.label}
                        checked={filters[key]}
                        onChange={(val) => updateFilter(key, val)}
                      />
                      <button
                        type="button"
                        aria-label={`Reset ${spec.label}`}
                        disabled={!isModified}
                        onClick={() => resetSingleFilter(key)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded px-2.5 py-1 font-mono text-mono-sm text-on-surface-variant hover:text-primary disabled:opacity-30"
                      >
                        Reset
                      </button>
                    </div>
                  );
                }

                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`filter-${key}`} className="text-body-sm font-medium text-on-surface">
                        {spec.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-mono-sm text-primary tabular-nums">
                          {filters[key]}
                          {spec.unit}
                        </span>
                        <button
                          type="button"
                          aria-label={`Reset ${spec.label}`}
                          disabled={!isModified}
                          onClick={() => resetSingleFilter(key)}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded px-2 text-label-sm text-on-surface-variant hover:text-primary disabled:opacity-30"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <input
                      id={`filter-${key}`}
                      type="range"
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      value={filters[key]}
                      onChange={(e) => updateFilter(key, Number(e.target.value))}
                      className="studio-range w-full"
                    />
                  </div>
                );
              })}
            </div>

            {apiError && <ErrorAlert message={apiError} />}

            {/* Approved Decision #6: Single "Save & Download" primary button */}
            <div className="border-t border-outline-variant pt-4">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                loading={saving}
                disabled={saving}
                onClick={handleSaveAndDownload}
              >
                <MaterialIcon name="download" />
                Save & Download
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
