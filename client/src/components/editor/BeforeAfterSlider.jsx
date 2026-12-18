import { useRef, useState } from 'react';
import { MaterialIcon } from '../ui/MaterialIcon.jsx';

const BACKDROP_CLASSES = {
  checker: 'checkerboard-bg',
  dark: 'bg-[#0F0F0F]',
  white: 'bg-[#FFFFFF]',
};

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeLabel = 'Original',
  afterLabel = 'Processed · Transparent PNG',
  backdrop = 'checker',
  initialPercent = 45,
}) {
  const [percent, setPercent] = useState(initialPercent);
  const containerRef = useRef(null);
  const draggingRef = useRef(false);

  const clamp = (val) => Math.min(95, Math.max(5, Math.round(val)));

  const updateFromClientX = (clientX) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setPercent(clamp(raw));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPercent((p) => clamp(p - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPercent((p) => clamp(p + 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setPercent(5);
    } else if (e.key === 'End') {
      e.preventDefault();
      setPercent(95);
    }
  };

  return (
    <div className="space-y-gutter-sm">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
        }}
        style={{ touchAction: 'none' }}
        className={`relative aspect-[4/3] w-full select-none overflow-hidden rounded-lg border border-outline-variant ${
          BACKDROP_CLASSES[backdrop] || BACKDROP_CLASSES.checker
        }`}
      >
        <img
          src={afterSrc}
          alt={afterLabel}
          className="absolute inset-0 h-full w-full object-contain pointer-events-none"
        />
        <span className="absolute right-3 top-3 z-10 rounded-full border border-outline-variant bg-surface/90 px-2.5 py-1 text-label-sm text-on-surface">
          {afterLabel}
        </span>

        {/* Original layer clipped dynamically via clip-path so alignment stays exact */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img
            src={beforeSrc}
            alt={beforeLabel}
            className="h-full w-full object-contain"
          />
          <span className="absolute left-3 top-3 z-10 rounded-full border border-outline-variant bg-surface/90 px-2.5 py-1 text-label-sm text-on-surface">
            {beforeLabel}
          </span>
        </div>

        <div
          className="absolute bottom-0 top-0 z-20 w-0.5 bg-primary"
          style={{ left: `${percent}%` }}
        >
          <div
            role="slider"
            tabIndex={0}
            aria-label="Before and after split comparison position"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={percent}
            onKeyDown={handleKeyDown}
            className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-surface bg-primary text-on-primary shadow"
          >
            <MaterialIcon name="code" size="text-[18px]" />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-2.5">
        <label htmlFor="compare-range-input" className="shrink-0 text-label-md text-on-surface-variant">
          Before / After
        </label>
        <input
          id="compare-range-input"
          type="range"
          min={5}
          max={95}
          value={percent}
          aria-label="Comparison split percentage"
          onChange={(e) => setPercent(clamp(Number(e.target.value)))}
          className="studio-range w-full"
        />
        <span className="w-10 text-right font-mono text-mono-sm tabular-nums text-primary">
          {percent}%
        </span>
      </div>
    </div>
  );
}
