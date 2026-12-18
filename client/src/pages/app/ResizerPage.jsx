import { useEffect, useState } from 'react';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { ToolWorkspaceHeader } from '../../components/editor/ToolWorkspaceHeader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Switch } from '../../components/ui/Switch.jsx';
import { CROP_MODES, RESIZER_LIMITS, RESIZER_PRESETS } from '../../config/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { useWorkspaceImage } from '../../hooks/useWorkspaceImage.js';
import { imageService } from '../../services/imageService.js';
import { transformService } from '../../services/transformService.js';
import { formatDimensions, triggerFileDownload } from '../../utils/formatters.js';

export function ResizerPage() {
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

  const [preset, setPreset] = useState('instagram_square');
  const [width, setWidth] = useState(1080);
  const [height, setHeight] = useState(1080);
  const [maintainAspectRatio, setMaintainAspectRatio] = useState(true);
  const [cropMode, setCropMode] = useState('fit');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);

  const numericW = Number(width) || 0;
  const numericH = Number(height) || 0;
  const totalPixels = numericW * numericH;

  const isDimOutOfRange =
    numericW < RESIZER_LIMITS.MIN_DIM ||
    numericW > RESIZER_LIMITS.MAX_DIM ||
    numericH < RESIZER_LIMITS.MIN_DIM ||
    numericH > RESIZER_LIMITS.MAX_DIM;
  const isPixelAreaExceeded = totalPixels > RESIZER_LIMITS.MAX_TOTAL_PIXELS;
  const scaleConflict = cropMode === 'scale' && maintainAspectRatio;
  const validationMessage = isDimOutOfRange
    ? `Width and height must each stay between ${RESIZER_LIMITS.MIN_DIM} and ${RESIZER_LIMITS.MAX_DIM} px.`
    : isPixelAreaExceeded
      ? `Total pixels (${totalPixels.toLocaleString('en-US')}) exceed ${RESIZER_LIMITS.MAX_TOTAL_PIXELS.toLocaleString('en-US')} (25 MP) maximum.`
      : scaleConflict
        ? 'Scale crop mode requires Maintain Aspect Ratio to be turned off.'
        : null;

  const debouncedParams = useDebouncedValue(
    { width: numericW, height: numericH, preset, cropMode, maintainAspectRatio },
    300
  );

  useEffect(() => {
    if (!activeImage || validationMessage) return;
    let active = true;
    const controller = new AbortController();
    transformService
      .resize(
        {
          imageId: activeImage.id,
          action: 'preview',
          ...debouncedParams,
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
  }, [activeImage, debouncedParams, validationMessage]);

  const handleWidthChange = (raw) => {
    setPreset('custom');
    const nextW = Number(raw);
    setWidth(raw === '' ? '' : nextW);
    if (maintainAspectRatio && activeImage?.width && activeImage?.height && nextW > 0) {
      const ratio = activeImage.height / activeImage.width;
      setHeight(Math.max(RESIZER_LIMITS.MIN_DIM, Math.round(nextW * ratio)));
    }
  };

  const handleHeightChange = (raw) => {
    setPreset('custom');
    const nextH = Number(raw);
    setHeight(raw === '' ? '' : nextH);
    if (maintainAspectRatio && activeImage?.width && activeImage?.height && nextH > 0) {
      const ratio = activeImage.width / activeImage.height;
      setWidth(Math.max(RESIZER_LIMITS.MIN_DIM, Math.round(nextH * ratio)));
    }
  };

  const handlePresetClick = (p) => {
    setPreset(p.id);
    if (p.width && p.height) {
      setWidth(p.width);
      setHeight(p.height);
    }
  };

  const handleCropChange = (nextMode) => {
    setCropMode(nextMode);
    if (nextMode === 'scale') {
      setMaintainAspectRatio(false);
    }
  };

  const handleSave = async ({ andDownload = false } = {}) => {
    if (!activeImage || validationMessage) return;
    setSaving(true);
    setApiError(null);
    try {
      const res = await transformService.resize({
        imageId: activeImage.id,
        action: 'save',
        preset,
        width: numericW,
        height: numericH,
        maintainAspectRatio,
        cropMode,
      });
      showToast({
        title: 'Resized image saved',
        message: `${numericW} × ${numericH} px added to My Images.`,
      });
      if (andDownload && res.processedImage?.id) {
        const dl = await imageService.getDownloadInfo(res.processedImage.id);
        triggerFileDownload(dl.downloadUrl, dl.filename);
      }
    } catch (err) {
      setApiError(err.message || 'Resize failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Image Resizer">
      <ToolWorkspaceHeader
        title="Image Resizer"
        subtitle="Resize precisely with social presets, HD 1080p, aspect lock, and Cloudinary crop modes."
        onChangeImage={() => setShowPicker((prev) => !prev)}
        changeImageLabel={showPicker ? 'Back to Canvas' : 'Upload New Image'}
      />

      {loadingImage && <Skeleton className="h-[420px] w-full rounded-xl" />}
      {loadError && <ErrorAlert message={loadError} onRetry={reloadImage} />}

      {!loadingImage && (showPicker || !activeImage) && (
        <ImageUploader
          title="Select or upload an image to resize"
          onImageSelected={(img) => {
            selectImage(img);
            setWidth(img.width);
            setHeight(img.height);
            setPreset('custom');
          }}
        />
      )}

      {!loadingImage && !showPicker && activeImage && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          <section className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-md xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                Original: {formatDimensions(activeImage.width, activeImage.height)}
              </span>
              <Badge tone="container" mono>
                Target: {numericW || 0} × {numericH || 0} px
              </Badge>
            </div>

            <div className="flex min-h-[380px] items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md">
              <div
                className="relative overflow-hidden rounded-lg border-2 border-primary bg-surface-container-high"
                style={{
                  aspectRatio: numericW > 0 && numericH > 0 ? `${numericW} / ${numericH}` : '1 / 1',
                  maxHeight: '380px',
                  maxWidth: '100%',
                }}
              >
                <img
                  src={previewUrl || activeImage.secureUrl}
                  alt={activeImage.originalFilename}
                  className={`h-full w-full ${
                    cropMode === 'fill'
                      ? 'object-cover'
                      : cropMode === 'scale'
                        ? 'object-fill'
                        : 'object-contain'
                  }`}
                />
                <span className="absolute bottom-2 right-2 rounded bg-surface/90 px-2 py-0.5 font-mono text-mono-sm text-primary tabular-nums">
                  {numericW || 0} × {numericH || 0}
                </span>
              </div>
            </div>
          </section>

          <aside className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-lg xl:col-span-4">
            <h2 className="text-title-lg text-on-surface">Dimensions & Presets</h2>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <Input
                id="resize-width"
                label="Width (px)"
                type="number"
                min={RESIZER_LIMITS.MIN_DIM}
                max={RESIZER_LIMITS.MAX_DIM}
                value={width}
                onChange={(e) => handleWidthChange(e.target.value)}
                inputClassName="font-mono tabular-nums"
              />
              <Input
                id="resize-height"
                label="Height (px)"
                type="number"
                min={RESIZER_LIMITS.MIN_DIM}
                max={RESIZER_LIMITS.MAX_DIM}
                value={height}
                onChange={(e) => handleHeightChange(e.target.value)}
                inputClassName="font-mono tabular-nums"
              />
            </div>

            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
              <Switch
                id="resize-aspect-lock"
                label="Maintain Aspect Ratio"
                checked={maintainAspectRatio}
                disabled={cropMode === 'scale'}
                onChange={setMaintainAspectRatio}
              />
            </div>

            <div className="space-y-2">
              <p className="text-label-md text-on-surface-variant">Dimension Presets</p>
              <div className="space-y-2">
                {RESIZER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p)}
                    className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-body-sm transition-colors duration-state-change ${
                      preset === p.id
                        ? 'border-2 border-primary bg-surface-container-high text-on-surface font-semibold'
                        : 'border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span>{p.label}</span>
                    <span className="font-mono text-mono-sm tabular-nums">
                      {p.width ? `${p.width}×${p.height}` : p.aspect}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="resize-crop-mode" className="text-label-md text-on-surface-variant">
                Crop Strategy
              </label>
              <select
                id="resize-crop-mode"
                value={cropMode}
                onChange={(e) => handleCropChange(e.target.value)}
                className="min-h-[44px] w-full rounded border border-outline-variant bg-surface-container-high px-3 py-2 text-body-md text-on-surface"
              >
                {CROP_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {(validationMessage || apiError) && (
              <ErrorAlert
                code={validationMessage ? 'VALIDATION_ERROR' : 'TRANSFORM_ERROR'}
                message={validationMessage || apiError}
              />
            )}

            <div className="space-y-2 border-t border-outline-variant pt-4">
              <Button
                variant="primary"
                className="w-full"
                loading={saving}
                disabled={Boolean(validationMessage) || saving}
                onClick={() => handleSave({ andDownload: true })}
              >
                <MaterialIcon name="download" />
                Save & Download
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                disabled={Boolean(validationMessage) || saving}
                onClick={() => handleSave({ andDownload: false })}
              >
                <MaterialIcon name="aspect_ratio" />
                Save to My Images
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
