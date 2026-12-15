import { useEffect, useRef } from 'react';
import { IDENTITY } from '@/config/identity';
import { getDictionary } from '@/i18n';
import { scrollToTarget } from '@/motion/lenisController';
import { toggleLocale, toggleVisualMode, useViewportState } from '@/motion/viewportStore';
import './HudBar.css';

export default function HudBar() {
  const { mode, locale } = useViewportState();
  const dict = getDictionary(locale);
  const coordsRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    const flushCoords = () => {
      rafId = 0;
      if (coordsRef.current) {
        const xStr = String(Math.max(0, Math.round(latestX))).padStart(4, '0');
        const yStr = String(Math.max(0, Math.round(latestY))).padStart(4, '0');
        coordsRef.current.textContent = `X:${xStr} Y:${yStr}`;
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      latestX = ev.clientX;
      latestY = ev.clientY;
      if (!rafId && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(flushCoords);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  const handleCliJump = () => {
    const term = document.getElementById('contact-terminal');
    if (term) {
      scrollToTarget('#contact-terminal', '#terminal-cmd-input');
    } else {
      window.location.href = '/#contact-terminal';
    }
  };

  return (
    <header className="ov-hud" aria-label="Telemetry HUD">
      <div className="ov-hud-inner">
        <div className="ov-hud-left">
          <a href="/" className="ov-hud-brand">
            <span className="ov-crosshair" aria-hidden="true" />
            <span>{IDENTITY.handle}</span>
          </a>

          <nav className="ov-hud-nav" aria-label="Primary sections">
            <a href="/#void-hero" className="ov-hud-link">
              {dict.hud.navHome}
            </a>
            <a href="/#plates-stream" className="ov-hud-link">
              {dict.hud.navArchive}
            </a>
            <a href="/#research-index" className="ov-hud-link">
              {dict.hud.navLogs}
            </a>
            <a href="/blog" className="ov-hud-link">
              {dict.hud.navBlog}
            </a>
            <a href="/#contact-terminal" className="ov-hud-link">
              {dict.hud.navSignal}
            </a>
          </nav>
        </div>

        <div className="ov-hud-right">
          <span ref={coordsRef} className="ov-hud-coords" aria-hidden="true">
            X:0000 Y:0000
          </span>

          <button
            type="button"
            className="ov-hud-btn"
            aria-pressed={mode === 'forensic'}
            aria-label={`${dict.hud.modeLabel}: ${mode === 'optic' ? dict.hud.modeOptic : dict.hud.modeForensic}`}
            onClick={() => toggleVisualMode()}
            data-testid="toggle-mode-btn"
          >
            [ {mode === 'optic' ? dict.hud.modeOptic : dict.hud.modeForensic} //{' '}
            {mode === 'optic' ? dict.hud.modeForensic : dict.hud.modeOptic} ]
          </button>

          <button
            type="button"
            className="ov-hud-btn"
            aria-pressed={locale === 'vi'}
            aria-label={`${dict.hud.localeLabel}: ${locale.toUpperCase()}`}
            onClick={() => toggleLocale()}
            data-testid="toggle-locale-btn"
          >
            [ {locale === 'en' ? 'EN' : 'VI'} // {locale === 'en' ? 'VI' : 'EN'} ]
          </button>

          <button
            type="button"
            className="ov-hud-btn ov-hud-cli-btn"
            onClick={handleCliJump}
            data-testid="hud-cli-btn"
          >
            {dict.hud.cliHint}
          </button>
        </div>
      </div>
    </header>
  );
}
