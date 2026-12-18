import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { ToolWorkspaceHeader } from '../../components/editor/ToolWorkspaceHeader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { COMPRESSION_PRESETS } from '../../config/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { useWorkspaceImage } from '../../hooks/useWorkspaceImage.js';
import { imageService } from '../../services/imageService.js';
import { transformService } from '../../services/transformService.js';
import { formatBytes, formatDimensions, triggerFileDownload } from '../../utils/formatters.js';

export function CompressorPage() {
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

  const [preset, setPreset] = useState('balanced');
  const [quality, setQuality] = useState(65);
  const [stats, setStats] = useState(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);

  const debouncedQuality = useDebouncedValue(quality, 250);

  useEffect(() => {
    if (!activeImage) return;
    let active = true;
    const controller = new AbortController();
    transformService
      .compress(
        {
          imageId: activeImage.id,
          action: 'preview',
          preset,
          quality: Number(debouncedQuality),
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (active) {
          setStats(res);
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
  }, [activeImage, preset, debouncedQuality]);

  const handlePresetClick = (p) => {
    setPreset(p.id);
    setQuality(p.quality);
  };

  const handleSaveAndDownload = async ({ andDownload = true } = {}) => {
    if (!activeImage) return;
    setSaving(true);
    setApiError(null);
    try {
      const res = await transformService.compress({
        imageId: activeImage.id,
        action: 'save',
        preset,
        quality: Number(quality),
      });
      setStats(res);
      showToast({
        title: 'Compressed image saved',
        message: `${formatBytes(res.compressedBytes)} saved to My Images.`,
      });
      if (andDownload && res.processedImage?.id) {
        const dl = await imageService.getDownloadInfo(res.processedImage.id);
        triggerFileDownload(dl.downloadUrl, dl.filename);
      }
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const origBytes = stats?.originalBytes ?? activeImage?.bytes ?? 0;
  const compBytes = stats?.compressedBytes ?? origBytes;
  const reductionPct = stats?.reductionPercent ?? 0;
  const sizeIncreased = Boolean(stats?.sizeIncreased);

  return (
    <AppShell title="Image Compressor">
      <ToolWorkspaceHeader
        title="Image Compressor"
        subtitle="Optimize byte weight across quality presets and custom sliders with exact size analytics."
        onChangeImage={() => setShowPicker((prev) => !prev)}
        changeImageLabel={showPicker ? 'Back to Canvas' : 'Upload Image'}
      />

      {loadingImage && <Skeleton className="h-[420px] w-full rounded-xl" />}
      {loadError && <ErrorAlert message={loadError} onRetry={reloadImage} />}

      {!loadingImage && (showPicker || !activeImage) && (
        <ImageUploader
          title="Select or upload an image to compress"
          onImageSelected={selectImage}
        />
      )}

      {!loadingImage && !showPicker && activeImage && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          <div className="space-y-gutter-md xl:col-span-8">
            <Card className="p-gutter-md">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                <span className="text-title-sm text-on-surface">{activeImage.originalFilename}</span>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {formatDimensions(activeImage.width, activeImage.height)}
                </span>
              </div>
              <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low">
                <img
                  src={stats?.previewUrl || activeImage.secureUrl}
                  alt={activeImage.originalFilename}
                  className="h-full w-full object-contain"
                />
              </div>
            </Card>

            {/* File Size Analytics Card */}
            <Card className="grid grid-cols-1 gap-gutter-md p-gutter-md sm:grid-cols-3">
              <div>
                <p className="text-body-sm text-on-surface-variant">Original File Size</p>
                <p className="mt-1 font-mono text-title-lg text-on-surface tabular-nums">
                  {formatBytes(origBytes)}
                </p>
              </div>
              <div>
                <p className="text-body-sm text-on-surface-variant">Compressed File Size</p>
                <p className="mt-1 font-mono text-title-lg text-on-surface tabular-nums">
                  {formatBytes(compBytes)}
                </p>
              </div>
              <div>
                <p className="text-body-sm text-on-surface-variant">Size Reduced</p>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`font-mono text-title-lg tabular-nums ${
                      sizeIncreased ? 'text-error' : 'text-primary'
                    }`}
                  >
                    {sizeIncreased ? `+${Math.abs(reductionPct)}%` : `-${reductionPct}%`}
                  </span>
                  <Badge tone={sizeIncreased ? 'error' : 'success'}>
                    {sizeIncreased ? 'No gain' : 'Smaller'}
                  </Badge>
                </div>
              </div>
            </Card>

            {sizeIncreased && (
              <div
                role="status"
                className="flex flex-col justify-between gap-3 rounded-xl border border-error/50 bg-error-container p-gutter-md text-on-error-container sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <p className="text-title-sm">Compression did not reduce byte size</p>
                  <p className="text-body-sm">
                    This asset is already compact at quality {quality}%. Try lowering quality or converting to WebP.
                  </p>
                </div>
                <Link
                  to={`/tools/converter?imageId=${activeImage.id}`}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded bg-primary px-4 text-label-md font-semibold text-on-primary"
                >
                  Convert to WebP
                </Link>
              </div>
            )}
          </div>

          <aside className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-lg xl:col-span-4">
            <h2 className="text-title-lg text-on-surface">Compression Settings</h2>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="comp-quality-slider" className="text-label-md text-on-surface-variant">
                  Quality
                </label>
                <span className="font-mono text-mono-md text-primary tabular-nums">{quality}%</span>
              </div>
              <input
                id="comp-quality-slider"
                type="range"
                min={1}
                max={100}
                value={quality}
                onChange={(e) => {
                  setPreset('custom');
                  setQuality(Number(e.target.value));
                }}
                className="studio-range w-full"
              />
              <div className="flex justify-between text-body-sm text-on-surface-variant">
                <span>Smaller File</span>
                <span>Higher Detail</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-label-md text-on-surface-variant">Compression Presets</p>
              {COMPRESSION_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetClick(p)}
                  className={`flex min-h-[46px] w-full items-center justify-between rounded-lg px-3.5 py-2 text-left transition-colors duration-state-change ${
                    preset === p.id
                      ? 'border-2 border-primary bg-surface-container-high text-on-surface'
                      : 'border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <div>
                    <p className="text-title-sm">{p.label}</p>
                    <p className="text-body-sm text-on-surface-variant">{p.badge}</p>
                  </div>
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {p.quality}%
                  </span>
                </button>
              ))}
            </div>

            {apiError && <ErrorAlert message={apiError} />}

            <div className="space-y-2 border-t border-outline-variant pt-4">
              <Button
                variant="primary"
                className="w-full"
                loading={saving}
                onClick={() => handleSaveAndDownload({ andDownload: true })}
              >
                <MaterialIcon name="download" />
                Save & Download
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                loading={saving}
                onClick={() => handleSaveAndDownload({ andDownload: false })}
              >
                <MaterialIcon name="compress" />
                Save to My Images
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
