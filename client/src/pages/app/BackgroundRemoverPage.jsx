import { useState } from 'react';
import { BeforeAfterSlider } from '../../components/editor/BeforeAfterSlider.jsx';
import { ImageUploader } from '../../components/editor/ImageUploader.jsx';
import { ToolWorkspaceHeader } from '../../components/editor/ToolWorkspaceHeader.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useWorkspaceImage } from '../../hooks/useWorkspaceImage.js';
import { aiService } from '../../services/aiService.js';
import { imageService } from '../../services/imageService.js';
import { formatBytes, formatDimensions, triggerFileDownload } from '../../utils/formatters.js';

const PROCESS_STAGES = [
  'Preparing image & checking credit balance...',
  'Removing background with AI (ClearBackdrop proxy)...',
  'Saving transparent PNG result...',
];

export function BackgroundRemoverPage() {
  const { credits, updateCredits, refreshMe } = useAuth();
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

  const [backdrop, setBackdrop] = useState('checker'); // checker | dark | white
  const [processing, setProcessing] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [result, setResult] = useState(null); // { originalImage, processedImage }
  const [aiError, setAiError] = useState(null);

  const handleSelectNew = (img) => {
    setResult(null);
    setAiError(null);
    selectImage(img);
  };

  const handleRemoveBackground = async () => {
    if (!activeImage || processing) return;
    setProcessing(true);
    setAiError(null);
    setStageIdx(0);

    const t1 = setTimeout(() => setStageIdx(1), 180);
    const t2 = setTimeout(() => setStageIdx(2), 450);

    try {
      const data = await aiService.removeBackground({ imageId: activeImage.id });
      if (data?.inProgress && !data?.processedImage) {
        setAiError({
          code: 'OPERATION_IN_PROGRESS',
          message: 'Background removal is still finishing in the background. Please try checking My Images in a moment.',
        });
        refreshMe().catch(() => {});
        return;
      }

      setResult({
        originalImage: data.originalImage || activeImage,
        processedImage: data.processedImage,
      });
      if (data.credits?.remaining !== undefined) {
        updateCredits({
          availableCredits: data.credits.remaining,
          usedCreditsThisPeriod: (credits?.usedCreditsThisPeriod ?? 0) + (data.credits.deducted ?? 1),
        });
      }
      showToast({
        title: 'Background removed',
        message: 'Saved automatically to My Images.',
      });
    } catch (err) {
      setAiError({
        code: err.code || 'AI_PROCESSING_ERROR',
        message: err.message || 'Background removal failed. Your credit was protected.',
      });
      refreshMe().catch(() => {});
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      setProcessing(false);
    }
  };

  const handleDownloadResult = async () => {
    const targetImg = result?.processedImage || activeImage;
    if (!targetImg) return;
    try {
      const info = await imageService.getDownloadInfo(targetImg.id);
      triggerFileDownload(info.downloadUrl, info.filename);
      showToast({ title: 'PNG download ready', message: info.filename });
    } catch (err) {
      showToast({ title: 'Download failed', message: err.message, tone: 'error' });
    }
  };

  const showUploadView = showPicker || !activeImage;
  const availableCredits = credits?.availableCredits ?? 0;

  return (
    <AppShell title="Background Remover">
      <ToolWorkspaceHeader
        title="Remove Image Background"
        subtitle="AI-powered transparent PNG cutouts verified server-side and auto-saved to My Images."
        extraActions={
          <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container p-1">
            <button
              type="button"
              disabled={!activeImage}
              onClick={() => setShowPicker(false)}
              className={`min-h-[44px] rounded px-3 text-label-md transition-colors duration-state-change disabled:opacity-40 ${
                !showUploadView
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Active Canvas
            </button>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className={`min-h-[44px] rounded px-3 text-label-md transition-colors duration-state-change ${
                showUploadView
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Upload Dropzone
            </button>
          </div>
        }
      />

      {loadingImage && <Skeleton className="h-[420px] w-full rounded-xl" />}
      {loadError && <ErrorAlert message={loadError} onRetry={reloadImage} />}

      {!loadingImage && showUploadView && (
        <ImageUploader
          title="Upload an image or pick one from My Images"
          onImageSelected={handleSelectNew}
        />
      )}

      {!loadingImage && !showUploadView && activeImage && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          {/* Left Canvas */}
          <section className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-md xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <div className="flex items-center gap-2">
                <Badge tone={result ? 'success' : 'neutral'}>
                  {result ? 'Transparent PNG Cutout Ready' : 'Original Ready'}
                </Badge>
                <span className="truncate text-title-sm text-on-surface">
                  {activeImage.originalFilename}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {formatDimensions(activeImage.width, activeImage.height)} ·{' '}
                {formatBytes(activeImage.bytes)}
              </span>
            </div>

            {result ? (
              <BeforeAfterSlider
                beforeSrc={result.originalImage.secureUrl}
                afterSrc={result.processedImage.secureUrl}
                beforeLabel="Original"
                afterLabel="Processed · Transparent PNG"
                backdrop={backdrop}
              />
            ) : (
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high">
                <img
                  src={activeImage.secureUrl}
                  alt={activeImage.originalFilename}
                  className="h-full w-full object-contain"
                />
                {processing && (
                  <div
                    role="status"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-4 text-center"
                  >
                    <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    <p className="text-title-md text-on-surface">{PROCESS_STAGES[stageIdx]}</p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Controls Panel */}
          <aside className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container p-gutter-lg xl:col-span-4">
            <div>
              <h2 className="text-title-lg text-on-surface">AI Removal Controls</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                1 credit per high-resolution cutout. Automatic credit protection if a failure occurs.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface-container-high px-3.5 py-2.5">
              <span className="text-body-sm text-on-surface-variant">Your Balance</span>
              <span className="font-mono text-mono-md text-primary tabular-nums">
                {availableCredits} {availableCredits === 1 ? 'credit' : 'credits'}
              </span>
            </div>

            {aiError && (
              <ErrorAlert
                code={aiError.code}
                message={aiError.message}
                showUpgradeLink={aiError.code === 'INSUFFICIENT_CREDITS'}
                onRetry={aiError.code === 'INSUFFICIENT_CREDITS' ? undefined : handleRemoveBackground}
              />
            )}

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={processing}
              disabled={processing}
              onClick={handleRemoveBackground}
            >
              <MaterialIcon name="auto_fix_high" />
              {result ? 'Re-Run Background Removal (1 Credit)' : 'Remove Background (1 Credit)'}
            </Button>

            {/* Backdrop Inspector Selector */}
            <div className="space-y-2 border-t border-outline-variant pt-4">
              <p className="text-label-md text-on-surface-variant">Canvas Backdrop</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'checker', label: 'Checker' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'white', label: 'White' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={backdrop === opt.id}
                    onClick={() => setBackdrop(opt.id)}
                    className={`min-h-[44px] rounded text-label-md transition-colors duration-state-change ${
                      backdrop === opt.id
                        ? 'border-2 border-primary bg-surface-container-high text-primary font-semibold'
                        : 'border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-outline-variant pt-4">
              {result && (
                <Button variant="primary" className="w-full" onClick={handleDownloadResult}>
                  <MaterialIcon name="download" />
                  Download PNG
                </Button>
              )}
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setResult(null);
                  setAiError(null);
                  setShowPicker(true);
                }}
              >
                <MaterialIcon name="refresh" />
                Start Over
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
