import { useEffect, useState } from 'react';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { ToolWorkspaceHeader } from '../../components/editor/ToolWorkspaceHeader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { CONVERT_FORMAT_OPTIONS } from '../../config/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useWorkspaceImage } from '../../hooks/useWorkspaceImage.js';
import { imageService } from '../../services/imageService.js';
import { transformService } from '../../services/transformService.js';
import { formatBytes, formatDimensions, triggerFileDownload } from '../../utils/formatters.js';

export function ConverterPage() {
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

  const [targetFormat, setTargetFormat] = useState('webp');
  const [backgroundColor, setBackgroundColor] = useState('#FFFFFF');
  const [previewInfo, setPreviewInfo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState(null);

  useEffect(() => {
    if (!activeImage) return;
    let active = true;
    const controller = new AbortController();
    transformService
      .convert(
        {
          imageId: activeImage.id,
          action: 'preview',
          targetFormat,
          backgroundColor,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (active) {
          setPreviewInfo(res);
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
  }, [activeImage, targetFormat, backgroundColor]);

  const handleSaveAndDownload = async ({ andDownload = true } = {}) => {
    if (!activeImage) return;
    setSaving(true);
    setApiError(null);
    try {
      const res = await transformService.convert({
        imageId: activeImage.id,
        action: 'save',
        targetFormat,
        backgroundColor,
      });
      setPreviewInfo(res);
      showToast({
        title: `Converted to ${targetFormat.toUpperCase()}`,
        message: 'Saved to My Images.',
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

  const transparencyLost = Boolean(
    previewInfo?.transparencyLost ||
      (activeImage?.hasTransparency && (targetFormat === 'jpg' || targetFormat === 'jpeg'))
  );

  return (
    <AppShell title="Format Converter">
      <ToolWorkspaceHeader
        title="Format Converter"
        subtitle="Convert images seamlessly across JPG, PNG, and WebP with transparency awareness."
        onChangeImage={() => setShowPicker((prev) => !prev)}
        changeImageLabel={showPicker ? 'Back to Canvas' : 'Upload Image'}
      />

      {loadingImage && <Skeleton className="h-[420px] w-full rounded-xl" />}
      {loadError && <ErrorAlert message={loadError} onRetry={reloadImage} />}

      {!loadingImage && (showPicker || !activeImage) && (
        <ImageUploader
          title="Select or upload an image to convert"
          onImageSelected={selectImage}
        />
      )}

      {!loadingImage && !showPicker && activeImage && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          <section className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-md xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge mono>Original: {(activeImage.format || 'png').toUpperCase()}</Badge>
                <MaterialIcon name="arrow_forward" size="text-[16px]" className="text-primary" />
                <Badge tone="primary" mono>
                  Target: {targetFormat.toUpperCase()}
                </Badge>
              </div>
              <span className="text-body-sm text-on-surface-variant">{activeImage.originalFilename}</span>
            </div>

            <div
              className={`aspect-[4/3] w-full overflow-hidden rounded-lg border border-outline-variant ${
                activeImage.hasTransparency && !transparencyLost
                  ? 'checkerboard-bg'
                  : 'bg-surface-container-low'
              }`}
              style={
                transparencyLost ? { backgroundColor } : undefined
              }
            >
              <img
                src={previewInfo?.previewUrl || activeImage.secureUrl}
                alt={activeImage.originalFilename}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
              <span>
                Original Size: {formatBytes(previewInfo?.originalBytes ?? activeImage.bytes)} ·{' '}
                {formatDimensions(activeImage.width, activeImage.height)}
              </span>
              <span className="text-primary">
                Estimated {targetFormat.toUpperCase()}:{' '}
                {formatBytes(previewInfo?.convertedBytes ?? activeImage.bytes)}
              </span>
            </div>
          </section>

          <aside className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-lg xl:col-span-4">
            <h2 className="text-title-lg text-on-surface">Output Format</h2>

            <div className="space-y-2.5">
              {CONVERT_FORMAT_OPTIONS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setTargetFormat(fmt.id)}
                  className={`flex min-h-[56px] w-full flex-col gap-1 rounded-lg p-3.5 text-left transition-colors duration-state-change ${
                    targetFormat === fmt.id
                      ? 'border-2 border-primary bg-surface-container-high text-on-surface'
                      : 'border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-title-sm font-semibold">{fmt.label}</span>
                    <span className="font-mono text-mono-sm text-primary">{fmt.ext}</span>
                  </div>
                  <p className="text-body-sm text-on-surface-variant">{fmt.description}</p>
                </button>
              ))}
            </div>

            {transparencyLost && (
              <div
                role="status"
                className="space-y-3 rounded-lg border border-error/50 bg-error-container p-3.5 text-on-error-container"
              >
                <div className="flex items-start gap-2">
                  <MaterialIcon name="warning" className="mt-0.5 shrink-0 text-error" size="text-[18px]" />
                  <div>
                    <p className="text-title-sm">Transparency Warning</p>
                    <p className="text-body-sm">
                      JPG does not support alpha transparency. Transparent areas will flatten onto a solid background color.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label htmlFor="flatten-bg-color" className="text-label-md">
                    Matte Background
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="flatten-bg-color"
                      type="color"
                      value={backgroundColor}
                      onChange={(e) => setBackgroundColor(e.target.value.toUpperCase())}
                      className="h-8 w-10 cursor-pointer rounded border border-outline bg-transparent"
                    />
                    <span className="font-mono text-mono-sm">{backgroundColor}</span>
                  </div>
                </div>
              </div>
            )}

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
                <MaterialIcon name="swap_horiz" />
                Save to My Images
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
