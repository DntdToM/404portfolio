import { useEffect, useRef, useState } from 'react';
import { createInversionLoupe, type InversionLoupeController } from '@/shaders/inversionLoupe';
import { useViewportState } from '@/motion/viewportStore';

const LOUPE_SIZE = 176;

export default function InversionLoupeOverlay() {
  const { mode, reducedMotion } = useViewportState();
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<InversionLoupeController | null>(null);
  const [cssFallback, setCssFallback] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(pointer: coarse)')?.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createInversionLoupe(canvas);
    controllerRef.current = controller;
    if (!controller.supported) {
      setCssFallback(true);
    }

    let activeImg: HTMLImageElement | null = null;
    let cursorX = -9999;
    let cursorY = -9999;
    let rafId = 0;

    const hideLoupe = () => {
      if (wrapRef.current) {
        wrapRef.current.style.opacity = '0';
      }
      activeImg = null;
    };

    const renderLoop = () => {
      rafId = 0;
      const wrap = wrapRef.current;
      if (!wrap || !activeImg || document.body.dataset.lightboxOpen === 'true') {
        hideLoupe();
        return;
      }

      const rect = activeImg.getBoundingClientRect();
      const inside =
        cursorX >= rect.left &&
        cursorX <= rect.right &&
        cursorY >= rect.top &&
        cursorY <= rect.bottom;

      if (!inside) {
        hideLoupe();
        return;
      }

      wrap.style.transform = `translate3d(${cursorX - LOUPE_SIZE / 2}px, ${cursorY - LOUPE_SIZE / 2}px, 0)`;

      if (controller.supported) {
        const rendered = controller.renderAt(
          activeImg,
          cursorX,
          cursorY,
          LOUPE_SIZE,
          modeRef.current
        );
        wrap.style.opacity = rendered ? '1' : '0';
      } else {
        wrap.style.opacity = '1';
      }
    };

    const scheduleRender = () => {
      if (!rafId && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(renderLoop);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      cursorX = ev.clientX;
      cursorY = ev.clientY;
      const target = ev.target as HTMLElement | null;
      const img = target?.closest?.('[data-loupe-img]') as HTMLImageElement | null;
      if (img) {
        activeImg = img;
        controller.preloadImage(img, () => {
          if (activeImg === img) {
            scheduleRender();
          }
        });
        scheduleRender();
      } else if (activeImg) {
        hideLoupe();
      }
    };

    const onScroll = () => {
      if (activeImg) {
        scheduleRender();
      }
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      controller.destroy();
      controllerRef.current = null;
    };
  }, [reducedMotion]);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-loupe-fallback={cssFallback ? 'css' : 'webgl'}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: `${LOUPE_SIZE}px`,
        height: `${LOUPE_SIZE}px`,
        pointerEvents: 'none',
        zIndex: 45,
        opacity: 0,
        transition: 'opacity 0.14s ease',
        borderRadius: '50%',
        overflow: 'hidden',
        border: cssFallback ? '1px solid var(--prism-cyan)' : 'none',
        backdropFilter: cssFallback ? 'invert(1) contrast(1.1)' : 'none',
      }}
    >
      <canvas
        ref={canvasRef}
        width={LOUPE_SIZE}
        height={LOUPE_SIZE}
        style={{
          width: '100%',
          height: '100%',
          display: cssFallback ? 'none' : 'block',
        }}
      />
    </div>
  );
}
