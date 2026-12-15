import { detectReducedMotion } from './viewportStore';

const HEX_GLYPHS = '0123456789ABCDEFx#/:';

export interface HexScrambleOptions {
  reducedMotion?: boolean;
  durationMs?: number;
}

export function scrambleText(
  element: HTMLElement | null,
  targetText: string,
  options: HexScrambleOptions = {}
): () => void {
  if (!element) return () => {};

  const { reducedMotion = false, durationMs = 420 } = options;

  if (
    reducedMotion ||
    typeof window === 'undefined' ||
    typeof window.requestAnimationFrame !== 'function'
  ) {
    element.textContent = targetText;
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  const startTime = performance.now();
  const len = targetText.length;

  const step = (now: number) => {
    if (cancelled) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    const revealedCount = Math.floor(progress * len);

    let out = '';
    for (let i = 0; i < len; i += 1) {
      const ch = targetText[i] ?? '';
      if (ch === ' ' || i < revealedCount) {
        out += ch;
      } else {
        const idx = Math.floor((Math.random() * HEX_GLYPHS.length + i + elapsed) % HEX_GLYPHS.length);
        out += HEX_GLYPHS[idx] ?? '0';
      }
    }

    element.textContent = out;

    if (progress < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      element.textContent = targetText;
    }
  };

  rafId = window.requestAnimationFrame(step);

  return () => {
    cancelled = true;
    if (rafId && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    element.textContent = targetText;
  };
}

/**
 * Bind hover/focus hex-scramble animation to static Astro link titles
 * matching `[data-scramble-link]` with bilingual `[data-scramble-text]` spans.
 */
export function initScrambleLinks(): () => void {
  if (typeof document === 'undefined') return () => {};

  const triggers = Array.from(document.querySelectorAll<HTMLElement>('[data-scramble-link]'));
  if (triggers.length === 0) return () => {};

  let activeCancel: (() => void) | null = null;
  const cleanups: Array<() => void> = [];

  for (const trigger of triggers) {
    const spans = Array.from(trigger.querySelectorAll<HTMLElement>('[data-scramble-text]'));
    for (const span of spans) {
      if (!span.dataset.originalText) {
        span.dataset.originalText = span.textContent ?? '';
      }
    }

    const handleTrigger = () => {
      const locale = document.documentElement.getAttribute('data-locale') === 'vi' ? 'vi' : 'en';
      const targetSpan =
        spans.find((s) => s.dataset.scrambleText === locale) ?? spans[0] ?? null;
      if (!targetSpan) return;

      const original = targetSpan.dataset.originalText ?? targetSpan.textContent ?? '';
      activeCancel?.();
      activeCancel = scrambleText(targetSpan, original, {
        reducedMotion: detectReducedMotion(),
      });
    };

    trigger.addEventListener('mouseenter', handleTrigger);
    trigger.addEventListener('focus', handleTrigger);
    cleanups.push(() => {
      trigger.removeEventListener('mouseenter', handleTrigger);
      trigger.removeEventListener('focus', handleTrigger);
    });
  }

  return () => {
    activeCancel?.();
    activeCancel = null;
    for (const cleanup of cleanups) cleanup();
  };
}
