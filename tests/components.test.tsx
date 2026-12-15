import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HudBar from '@/components/hud/HudBar';
import VoidPrismCanvas from '@/components/hud/VoidPrismCanvas';
import ResearchIndex from '@/components/research/ResearchIndex';
import DarkroomLightbox from '@/components/gallery/DarkroomLightbox';
import InversionLoupeOverlay from '@/components/gallery/InversionLoupeOverlay';
import ContactTerminal from '@/components/terminal/ContactTerminal';
import { resetViewportStoreForTests } from '@/motion/viewportStore';

const SAMPLE_PLATES = [
  {
    id: 'plate-01',
    code: 'PL.01 // CAUSTIC',
    title: { en: 'Prism Study', vi: 'Nghiên Cứu Lăng Kính' },
    caption: { en: 'Sample caption', vi: 'Chú thích mẫu' },
    exif: { focal: '35MM', aperture: 'F/1.4', shutter: '1/500S', iso: '400', stock: 'T-MAX' },
    coordinates: '10.7769°N 106.7009°E',
    rawPngUrl: '/assets/plate-01.png',
    sha256: '006ff634be7a4841144dd35ccf961d21d698841e5bb5757217ba43739defd12c',
    width: 960,
    height: 640,
  },
  {
    id: 'plate-02',
    code: 'PL.02 // MONOLITH',
    title: { en: 'Sodium Wedge', vi: 'Khối Ánh Natri' },
    caption: { en: 'Second plate', vi: 'Bản thứ hai' },
    exif: { focal: '50MM', aperture: 'F/2.0', shutter: '1/125S', iso: '800', stock: 'HP5' },
    coordinates: '10.7812°N 106.6951°E',
    rawPngUrl: '/assets/plate-02.png',
    sha256: '8b465607a78bdb6b989de457cd4a5a09bdc5d71f2a9ba10b1a6fe3dfaaf0dff1',
    width: 720,
    height: 960,
  },
];

describe('Optical Void interactive islands', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.body.dataset.lightboxOpen;
    resetViewportStoreForTests();
  });

  it('mounts VoidPrismCanvas cleanly without WebGL in JSDOM', () => {
    render(<VoidPrismCanvas />);
    expect(screen.getByTestId('void-prism-canvas')).toBeInTheDocument();
  });

  it('toggles OPTIC/FORENSIC and EN/VI in HudBar', () => {
    render(<HudBar />);
    const modeBtn = screen.getByTestId('toggle-mode-btn');
    const localeBtn = screen.getByTestId('toggle-locale-btn');

    expect(modeBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(modeBtn);
    expect(modeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-mode')).toBe('forensic');

    fireEvent.click(localeBtn);
    expect(localeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.getAttribute('data-locale')).toBe('vi');
  });

  it('renders ResearchIndex rows and updates wireframe topology on focus', () => {
    render(<ResearchIndex />);
    expect(screen.getByText('0x01')).toBeInTheDocument();
    expect(screen.getByText(/Adversarial Malware Generation via Reinforcement Learning/i)).toBeInTheDocument();
    expect(screen.getByText(/LIVE TOPOLOGY \/\/ 0x01/i)).toBeInTheDocument();

    const secondLink = screen.getByRole('link', { name: /0x02/i });
    expect(secondLink).toHaveAttribute('href', '/logs/adversarial-malware-upcoming');
    fireEvent.focus(secondLink);
    expect(screen.getByText(/LIVE TOPOLOGY \/\/ 0x02/i)).toBeInTheDocument();
  });

  it('mounts InversionLoupeOverlay cleanly with CSS fallback when WebGL is unavailable', () => {
    const { container } = render(<InversionLoupeOverlay />);
    const loupe = container.querySelector('[data-loupe-fallback]');
    expect(loupe).toHaveAttribute('data-loupe-fallback', 'css');
  });

  it('handles DarkroomLightbox mode switching, split slider/layer, focus trap, and Escape close', () => {
    const onClose = vi.fn();
    render(<DarkroomLightbox plates={SAMPLE_PLATES} initialIndex={0} onClose={onClose} />);

    expect(screen.getByTestId('darkroom-lightbox')).toBeInTheDocument();
    expect(document.body.dataset.lightboxOpen).toBe('true');

    // Focus trap: Shift+Tab from first focusable element wraps to last focusable element inside dialog
    const dialog = screen.getByTestId('darkroom-lightbox');
    const focusables = dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])');
    const firstBtn = focusables[0]!;
    const lastBtn = focusables[focusables.length - 1]!;
    firstBtn.focus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    fireEvent.click(screen.getByTestId('lb-mode-split'));
    expect(screen.getByTestId('lb-split-view')).toBeInTheDocument();

    const slider = screen.getByRole('slider');
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    // ArrowRight on range slider must NOT step to PL.02
    expect(screen.getByText('PL.01 // CAUSTIC')).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: '72' } });
    expect(slider).toHaveValue('72');

    // Toggle split layer between X-Ray and LSB
    const lsbSplitBtn = screen.getByTestId('lb-split-layer-lsb');
    fireEvent.click(lsbSplitBtn);
    expect(lsbSplitBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('darkroom-lightbox')).not.toBeInTheDocument();
  });

  it('focuses ContactTerminal on "/" or Ctrl+K and executes CLI commands', () => {
    render(<ContactTerminal />);
    expect(screen.getByText(/404C0d3 · bardai0710@gmail\.com/i)).toBeInTheDocument();
    const input = screen.getByTestId('terminal-cmd-input') as HTMLInputElement;

    // Pressing '/' outside input focuses CLI input
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(input);

    // Run mode forensic and lang vi commands
    fireEvent.change(input, { target: { value: 'mode forensic' } });
    fireEvent.submit(input.closest('form')!);
    expect(document.documentElement.getAttribute('data-mode')).toBe('forensic');

    fireEvent.change(input, { target: { value: 'lang vi' } });
    fireEvent.submit(input.closest('form')!);
    expect(document.documentElement.getAttribute('data-locale')).toBe('vi');

    // Verify fingerprint button updates status
    fireEvent.click(screen.getByTestId('verify-fp-btn'));
    expect(screen.getByTestId('terminal-log').textContent).toContain('9F4C 2E81');

    // Ignore '/' shortcut when lightbox is open
    input.blur();
    document.body.dataset.lightboxOpen = 'true';
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).not.toBe(input);
  });
});
