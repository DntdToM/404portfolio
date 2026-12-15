import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { detectReducedMotion } from './viewportStore';

let lenisInstance: Lenis | null = null;
let rafCallback: ((time: number) => void) | null = null;
let gsapRegistered = false;
let parallaxTriggers: ScrollTrigger[] = [];

export function initMotionEngine(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  destroyMotionEngine();

  if (detectReducedMotion()) {
    return;
  }

  if (!gsapRegistered) {
    gsap.registerPlugin(ScrollTrigger);
    gsapRegistered = true;
  }

  lenisInstance = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.4,
  });

  lenisInstance.on('scroll', ScrollTrigger.update);

  rafCallback = (time: number) => {
    lenisInstance?.raf(time * 1000);
  };
  gsap.ticker.add(rafCallback);
  gsap.ticker.lagSmoothing(0);

  const plates = document.querySelectorAll<HTMLElement>('[data-parallax-speed]');
  plates.forEach((el) => {
    const speed = Number.parseFloat(el.dataset.parallaxSpeed ?? '0');
    if (!Number.isFinite(speed) || speed === 0) return;

    const tween = gsap.to(el, {
      yPercent: speed * 18,
      ease: 'none',
      scrollTrigger: {
        trigger: el,
        start: 'top bottom',
        end: 'bottom top',
        scrub: true,
      },
    });
    if (tween.scrollTrigger) {
      parallaxTriggers.push(tween.scrollTrigger);
    }
  });

  ScrollTrigger.refresh();
}

export function destroyMotionEngine(): void {
  parallaxTriggers.forEach((trigger) => trigger.kill());
  parallaxTriggers = [];

  if (rafCallback) {
    gsap.ticker.remove(rafCallback);
    rafCallback = null;
  }

  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }
}

export function scrollToTarget(selector: string, focusSelector?: string): void {
  if (typeof document === 'undefined') return;
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;

  const focusEl = () => {
    if (!focusSelector) return;
    const el = document.querySelector<HTMLElement>(focusSelector);
    el?.focus({ preventScroll: true });
  };

  if (lenisInstance) {
    lenisInstance.scrollTo(target, {
      offset: -64,
      duration: 0.9,
      onComplete: focusEl,
    });
  } else {
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        behavior: detectReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
    }
    window.setTimeout(focusEl, 220);
  }
}
