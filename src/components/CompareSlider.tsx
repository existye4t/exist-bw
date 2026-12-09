import React, { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useI18n } from '../useI18n';
import { toGrayscale } from '../utils/grayscale';
import type { Adjustments } from '../types';

interface CompareSliderProps {
  beforeUrl: string;
  animatedAfterUrl?: string;
  adjustments: Adjustments;
  alt: string;
}

// The original sits on the left of the divider, the adjusted result on the
// right. The canvas gives immediate feedback while editing; when the animated
// result is ready, the browser plays the actual encoded GIF on the right.
export const CompareSlider: React.FC<CompareSliderProps> = ({ beforeUrl, animatedAfterUrl, adjustments, alt }) => {
  const { t } = useI18n();
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef<ImageData | null>(null);
  const [position, setPosition] = useState(50);
  const [frameWidth, setFrameWidth] = useState(0);
  const [replayCount, setReplayCount] = useState(0);
  // A new fragment reloads the animation without creating another blob URL.
  const replayFragment = animatedAfterUrl && replayCount > 0 ? `#replay-${replayCount}` : '';

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => setFrameWidth(frame.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const { mode, brightness, contrast, exposure } = adjustments;

  const paint = useCallback((applied: Adjustments) => {
    const source = sourceRef.current;
    const canvas = canvasRef.current;
    if (!source || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== source.width) canvas.width = source.width;
    if (canvas.height !== source.height) canvas.height = source.height;
    const frame = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
    toGrayscale(frame, applied);
    ctx.putImageData(frame, 0, 0);
  }, []);

  const paintLatest = useEffectEvent(() => paint(adjustments));

  useEffect(() => {
    let cancelled = false;
    sourceRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    if (!beforeUrl) return;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const maxEdge = 1400;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const scratch = document.createElement('canvas');
      scratch.width = width;
      scratch.height = height;
      const ctx = scratch.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, width, height);
      sourceRef.current = ctx.getImageData(0, 0, width, height);
      paintLatest();
    };
    img.src = beforeUrl;
    return () => {
      cancelled = true;
    };
  }, [beforeUrl]);

  useEffect(() => {
    paintLatest();
  }, [mode, brightness, contrast, exposure]);

  const updateFromPointer = useCallback((clientX: number) => {
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    if (rect.width === 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, Math.round(next))));
  }, []);

  function updateFromKeyboard(event: React.KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        setPosition((current) => Math.max(0, current - 5));
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        setPosition((current) => Math.min(100, current + 5));
        break;
      case 'Home':
        setPosition(0);
        break;
      case 'End':
        setPosition(100);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  const comparison = (
    <div
      ref={frameRef}
      role="slider"
      tabIndex={0}
      aria-label={t('compare.slider')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={position}
      aria-valuetext={t('compare.position', { n: position })}
      className="relative w-full cursor-ew-resize overflow-hidden rounded-2xl bg-secondary select-none touch-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      style={{ aspectRatio: '16 / 10' }}
      onKeyDown={updateFromKeyboard}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateFromPointer(event.clientX);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) updateFromPointer(event.clientX);
      }}
    >
      {beforeUrl && (
        <img
          src={beforeUrl + replayFragment}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          draggable={false}
        />
      )}

      <div className="absolute inset-y-0 right-0 overflow-hidden" style={{ width: `${100 - position}%` }}>
        <canvas
          ref={canvasRef}
          aria-label={alt}
          aria-hidden={Boolean(animatedAfterUrl)}
          hidden={Boolean(animatedAfterUrl)}
          className="absolute inset-y-0 right-0 h-full max-w-none object-contain"
          style={{ width: frameWidth || undefined }}
        />
        {animatedAfterUrl && (
          <img
            src={animatedAfterUrl + replayFragment}
            alt={alt}
            className="absolute inset-y-0 right-0 h-full max-w-none object-contain"
            style={{ width: frameWidth || undefined }}
            draggable={false}
          />
        )}
      </div>

      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${position}%` }}>
        <div className="absolute inset-y-0 -translate-x-1/2 w-px bg-white/80" />
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/70 text-white backdrop-blur-sm">
          <span className="text-xs tracking-tighter">‹ ›</span>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[10px] tracking-widest text-white/70 uppercase">
        {t('compare.original')}
      </div>
      <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[10px] tracking-widest text-white/70 uppercase">
        {t('compare.result')}
      </div>
    </div>
  );

  return (
    <>
      {comparison}
      {animatedAfterUrl && (
        <button
          type="button"
          className="mt-3 rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:text-white"
          onClick={() => setReplayCount((count) => count + 1)}
        >
          {t('compare.replay')}
        </button>
      )}
    </>
  );
};
