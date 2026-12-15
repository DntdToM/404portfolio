import { useCallback, useEffect, useRef, useState } from 'react';
import type { ForensicPhotoPlate } from '@/data/photos';
import {
  computeRgbHistogram,
  decodeLsbPayload,
  extractLsbBitPlane,
  verifyBufferSha256,
  type LsbDecodeResult,
} from '@/forensics/pixelAnalyzer';
import { getDictionary } from '@/i18n';
import { useViewportState } from '@/motion/viewportStore';
import './DarkroomLightbox.css';

export type InspectorMode = 'original' | 'xray' | 'lsb' | 'split';

export interface DarkroomLightboxProps {
  plates: Array<
    Pick<
      ForensicPhotoPlate,
      'id' | 'code' | 'title' | 'caption' | 'exif' | 'coordinates' | 'rawPngUrl' | 'sha256' | 'width' | 'height'
    >
  >;
  initialIndex?: number | null;
  onClose?: () => void;
}

export default function DarkroomLightbox({
  plates,
  initialIndex = null,
  onClose,
}: DarkroomLightboxProps) {
  const { locale } = useViewportState();
  const dict = getDictionary(locale);

  const [activeIndex, setActiveIndex] = useState<number | null>(initialIndex);
  const [inspectMode, setInspectMode] = useState<InspectorMode>('original');
  const [splitRatio, setSplitRatio] = useState(50);
  const [splitLayer, setSplitLayer] = useState<'xray' | 'lsb'>('xray');
  const [lsbResult, setLsbResult] = useState<LsbDecodeResult | null>(null);
  const [lsbLoading, setLsbLoading] = useState(false);
  const [lsbCanvasData, setLsbCanvasData] = useState<{
    width: number;
    height: number;
    pixels: Uint8ClampedArray;
  } | null>(null);
  const [shaStatus, setShaStatus] = useState<'idle' | 'verifying' | 'ok' | 'fail'>('idle');
  const [computedHex, setComputedHex] = useState<string>('');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const histogramCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lsbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lsbSplitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const activePlateIdRef = useRef<string | null>(null);

  useEffect(() => {
    setActiveIndex(initialIndex);
  }, [initialIndex]);

  const activePlate = activeIndex !== null ? plates[activeIndex] ?? null : null;
  activePlateIdRef.current = activePlate?.id ?? null;

  const closeModal = useCallback(() => {
    setActiveIndex(null);
    if (typeof document !== 'undefined') {
      delete document.body.dataset.lightboxOpen;
    }
    prevFocusRef.current?.focus?.();
    onClose?.();
  }, [onClose]);

  const stepPlate = useCallback(
    (delta: number) => {
      if (activeIndex === null || plates.length === 0) return;
      setActiveIndex((activeIndex + delta + plates.length) % plates.length);
    },
    [activeIndex, plates.length]
  );

  // Listen for custom open events from SpatialPhotoStream.astro
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ index?: number; id?: string }>;
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      if (typeof custom.detail?.index === 'number') {
        setActiveIndex(custom.detail.index);
        return;
      }
      if (custom.detail?.id) {
        const idx = plates.findIndex((p) => p.id === custom.detail.id);
        if (idx >= 0) setActiveIndex(idx);
      }
    };
    window.addEventListener('ov:open-lightbox', onOpenEvent);
    return () => window.removeEventListener('ov:open-lightbox', onOpenEvent);
  }, [plates]);

  // Body flag, keyboard Esc/Arrows + Tab focus trap, and initial focus
  useEffect(() => {
    if (activePlate === null) return;
    if (typeof document !== 'undefined') {
      document.body.dataset.lightboxOpen = 'true';
    }
    closeBtnRef.current?.focus();

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeModal();
        return;
      }

      if (ev.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        const active = document.activeElement as HTMLElement | null;

        if (ev.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialogRef.current.contains(active)) {
          ev.preventDefault();
          first.focus();
        }
        return;
      }

      const targetTag = (ev.target as HTMLElement | null)?.tagName?.toUpperCase();
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
        return;
      }

      if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        stepPlate(-1);
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        stepPlate(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (typeof document !== 'undefined') {
        delete document.body.dataset.lightboxOpen;
      }
    };
  }, [activePlate, closeModal, stepPlate]);

  // Load untouched lossless PNG pixels for Histogram + LSB Bit-Plane + Payload Decode
  useEffect(() => {
    if (!activePlate || typeof window === 'undefined') return;

    let cancelled = false;
    setLsbLoading(true);
    setLsbResult(null);
    setLsbCanvasData(null);
    setShaStatus('idle');
    setComputedHex('');

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const w = img.naturalWidth || activePlate.width;
      const h = img.naturalHeight || activePlate.height;
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        setLsbLoading(false);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);

      const decoded = decodeLsbPayload(imageData.data);
      const bitPlane = extractLsbBitPlane(imageData.data);
      const hist = computeRgbHistogram(imageData.data);

      setLsbResult(decoded);
      setLsbCanvasData({ width: w, height: h, pixels: bitPlane });
      setLsbLoading(false);

      // Draw RGB + Luma Histogram
      const histCanvas = histogramCanvasRef.current;
      const hCtx = histCanvas?.getContext('2d');
      if (histCanvas && hCtx) {
        const cw = histCanvas.width;
        const ch = histCanvas.height;
        hCtx.clearRect(0, 0, cw, ch);
        const norm = Math.max(1, hist.maxCount);

        const drawChannel = (bins: number[], stroke: string, lineWidth = 1.1) => {
          hCtx.beginPath();
          hCtx.strokeStyle = stroke;
          hCtx.lineWidth = lineWidth;
          for (let i = 0; i < 256; i += 1) {
            const x = (i / 255) * cw;
            const y = ch - ((bins[i] ?? 0) / norm) * (ch - 8) - 2;
            if (i === 0) hCtx.moveTo(x, y);
            else hCtx.lineTo(x, y);
          }
          hCtx.stroke();
        };

        drawChannel(hist.luma, 'rgba(242, 242, 245, 0.45)', 1.4);
        drawChannel(hist.r, '#ff2a6d', 1.1);
        drawChannel(hist.g, '#8ce99a', 1.0);
        drawChannel(hist.b, '#05d9e8', 1.1);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLsbLoading(false);
      }
    };
    img.src = activePlate.rawPngUrl;

    return () => {
      cancelled = true;
    };
  }, [activePlate]);

  // Paint LSB Bit-Plane canvas whenever pixels or mode updates
  useEffect(() => {
    if (!lsbCanvasData) return;
    const paint = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      canvas.width = lsbCanvasData.width;
      canvas.height = lsbCanvasData.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgData = ctx.createImageData(lsbCanvasData.width, lsbCanvasData.height);
      imgData.data.set(lsbCanvasData.pixels);
      ctx.putImageData(imgData, 0, 0);
    };
    paint(lsbCanvasRef.current);
    paint(lsbSplitCanvasRef.current);
  }, [lsbCanvasData, inspectMode, splitLayer]);

  const updateSplitFromClientX = (clientX: number) => {
    const el = splitContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.min(100, Math.max(0, Math.round(((clientX - rect.left) / rect.width) * 100)));
    setSplitRatio(pct);
  };

  const handleVerifySha256 = async () => {
    if (!activePlate || shaStatus === 'verifying') return;
    const targetId = activePlate.id;
    const expected = activePlate.sha256;
    const url = activePlate.rawPngUrl;
    setShaStatus('verifying');
    try {
      const resp = await fetch(url);
      const buf = await resp.arrayBuffer();
      const res = await verifyBufferSha256(buf, expected);
      if (activePlateIdRef.current !== targetId) return;
      setComputedHex(res.actualHex);
      setShaStatus(res.verified ? 'ok' : 'fail');
    } catch {
      if (activePlateIdRef.current !== targetId) return;
      setShaStatus('fail');
    }
  };

  if (!activePlate) return null;

  return (
    <div
      ref={dialogRef}
      className="ov-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ov-lightbox-title"
      data-testid="darkroom-lightbox"
    >
      <div className="ov-lightbox-topbar">
        <div>
          <strong id="ov-lightbox-title">{activePlate.code}</strong>
          <span> — {activePlate.title[locale]}</span>
        </div>

        <div className="ov-lightbox-controls">
          <button
            type="button"
            className="ov-lb-btn"
            aria-pressed={inspectMode === 'original'}
            onClick={() => setInspectMode('original')}
          >
            {dict.lightbox.modeOriginal}
          </button>
          <button
            type="button"
            className="ov-lb-btn"
            aria-pressed={inspectMode === 'xray'}
            onClick={() => setInspectMode('xray')}
            data-testid="lb-mode-xray"
          >
            {dict.lightbox.modeXray}
          </button>
          <button
            type="button"
            className="ov-lb-btn"
            aria-pressed={inspectMode === 'lsb'}
            onClick={() => setInspectMode('lsb')}
            data-testid="lb-mode-lsb"
          >
            {dict.lightbox.modeLsb}
          </button>
          <button
            type="button"
            className="ov-lb-btn"
            aria-pressed={inspectMode === 'split'}
            onClick={() => setInspectMode('split')}
            data-testid="lb-mode-split"
          >
            {dict.lightbox.modeSplit}
          </button>

          <button type="button" className="ov-lb-btn" onClick={() => stepPlate(-1)}>
            ← {dict.lightbox.prevLabel}
          </button>
          <button type="button" className="ov-lb-btn" onClick={() => stepPlate(1)}>
            {dict.lightbox.nextLabel} →
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            className="ov-lb-btn"
            onClick={closeModal}
            data-testid="lb-close-btn"
          >
            {dict.lightbox.closeLabel}
          </button>
        </div>
      </div>

      <div className="ov-lightbox-body">
        <div className="ov-lightbox-stage">
          <div className="ov-lightbox-viewport" data-inspect-mode={inspectMode}>
            {inspectMode === 'original' && (
              <img
                src={activePlate.rawPngUrl}
                alt={activePlate.title[locale]}
                className="ov-lightbox-img"
              />
            )}

            {inspectMode === 'xray' && (
              <img
                src={activePlate.rawPngUrl}
                alt={`${activePlate.title[locale]} (X-Ray)`}
                className="ov-lightbox-img ov-lightbox-img--xray"
              />
            )}

            {inspectMode === 'lsb' &&
              (lsbLoading || !lsbCanvasData ? (
                <div className="ov-lsb-loading-box">{dict.lightbox.lsbLoading}</div>
              ) : (
                <canvas
                  ref={lsbCanvasRef}
                  className="ov-lightbox-lsb-canvas"
                  aria-label="LSB Bit-Plane visualization"
                />
              ))}

            {inspectMode === 'split' && (
              <div
                ref={splitContainerRef}
                className="ov-split-container"
                data-testid="lb-split-view"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  updateSplitFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) {
                    updateSplitFromClientX(e.clientX);
                  }
                }}
              >
                <img
                  src={activePlate.rawPngUrl}
                  alt={activePlate.title[locale]}
                  className="ov-lightbox-img"
                  draggable={false}
                />
                <div
                  className="ov-split-overlay"
                  style={{ clipPath: `inset(0 0 0 ${splitRatio}%)` }}
                >
                  {splitLayer === 'lsb' && lsbCanvasData ? (
                    <canvas
                      ref={lsbSplitCanvasRef}
                      className="ov-lightbox-lsb-canvas"
                      aria-hidden="true"
                    />
                  ) : (
                    <img
                      src={activePlate.rawPngUrl}
                      alt=""
                      aria-hidden="true"
                      className="ov-lightbox-img ov-lightbox-img--xray"
                      draggable={false}
                    />
                  )}
                </div>
                <div
                  className="ov-split-divider"
                  style={{ left: `${splitRatio}%` }}
                  aria-hidden="true"
                />
              </div>
            )}
          </div>

          {inspectMode === 'split' && (
            <div className="ov-split-controls">
              <label className="ov-split-range-wrap">
                <span>
                  {dict.lightbox.splitSliderLabel}: {splitRatio}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitRatio}
                  onChange={(e) => setSplitRatio(Number(e.target.value))}
                  className="ov-split-range"
                  aria-label={dict.lightbox.splitSliderLabel}
                />
              </label>
              <div className="ov-split-layer-toggle">
                <button
                  type="button"
                  className="ov-lb-btn"
                  aria-pressed={splitLayer === 'xray'}
                  onClick={() => setSplitLayer('xray')}
                  data-testid="lb-split-layer-xray"
                >
                  {dict.lightbox.modeXray}
                </button>
                <button
                  type="button"
                  className="ov-lb-btn"
                  aria-pressed={splitLayer === 'lsb'}
                  onClick={() => setSplitLayer('lsb')}
                  data-testid="lb-split-layer-lsb"
                >
                  {dict.lightbox.modeLsb}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="ov-lightbox-sidebar">
          <section className="ov-lb-panel">
            <h2 className="ov-lb-panel-title">{dict.lightbox.exifTitle}</h2>
            <p className="ov-lb-sub">{dict.lightbox.rawAssetNote}</p>
            <div>
              {activePlate.exif.focal} · {activePlate.exif.aperture} · {activePlate.exif.shutter} · ISO{' '}
              {activePlate.exif.iso} · {activePlate.exif.stock}
            </div>
            <p className="ov-lb-sub" style={{ marginTop: '0.45rem' }}>
              {activePlate.coordinates}
            </p>
          </section>

          <section className="ov-lb-panel">
            <h2 className="ov-lb-panel-title">{dict.lightbox.histogramTitle}</h2>
            <p className="ov-lb-sub">{dict.lightbox.histogramSubtitle}</p>
            <canvas
              ref={histogramCanvasRef}
              width={256}
              height={112}
              className="ov-histogram-canvas"
              aria-label="RGB Luminance Histogram"
            />
          </section>

          <section className="ov-lb-panel">
            <h2 className="ov-lb-panel-title">{dict.lightbox.lsbTitle}</h2>
            {lsbLoading ? (
              <p className="ov-lb-sub">{dict.lightbox.lsbLoading}</p>
            ) : lsbResult?.ok && lsbResult.parsed ? (
              <>
                <p className="ov-lb-sub">{dict.lightbox.lsbDecodedLabel}</p>
                <pre className="ov-stego-pre" data-testid="lb-lsb-json">
                  {JSON.stringify(lsbResult.parsed, null, 2)}
                </pre>
              </>
            ) : (
              <p className="ov-lb-sub">{dict.lightbox.lsbEmptyLabel}</p>
            )}
          </section>

          <section className="ov-lb-panel">
            <h2 className="ov-lb-panel-title">{dict.lightbox.integrityTitle}</h2>
            <p className="ov-sha-line">{activePlate.sha256}</p>
            <button
              type="button"
              className="ov-lb-btn"
              onClick={handleVerifySha256}
              data-testid="lb-verify-sha-btn"
            >
              {shaStatus === 'verifying'
                ? dict.gallery.verifying
                : shaStatus === 'ok'
                  ? dict.gallery.verifiedOk
                  : shaStatus === 'fail'
                    ? dict.gallery.verifiedFail
                    : dict.lightbox.integrityRun}
            </button>
            {computedHex && (
              <p
                className={`ov-sha-line ${shaStatus === 'ok' ? 'ov-status-ok' : 'ov-status-fail'}`}
              >
                {computedHex}
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
