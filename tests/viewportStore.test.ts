import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOCALE_STORAGE_KEY,
  MODE_STORAGE_KEY,
  getViewportState,
  resetViewportStoreForTests,
  setLocale,
  setVisualMode,
  syncAttributesFromStorage,
  toggleLocale,
  toggleVisualMode,
} from '@/motion/viewportStore';

describe('viewportStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-mode');
    document.documentElement.removeAttribute('data-locale');
    document.documentElement.removeAttribute('lang');
    resetViewportStoreForTests();
  });

  it('defaults to optic mode and en locale when storage is empty', () => {
    const state = getViewportState();
    expect(state.mode).toBe('optic');
    expect(state.locale).toBe('en');
    expect(document.documentElement.getAttribute('data-mode')).toBe('optic');
    expect(document.documentElement.getAttribute('data-locale')).toBe('en');
  });

  it('persists OPTIC/FORENSIC and EN/VI toggles to localStorage and DOM', () => {
    expect(toggleVisualMode()).toBe('forensic');
    expect(window.localStorage.getItem(MODE_STORAGE_KEY)).toBe('forensic');
    expect(document.documentElement.getAttribute('data-mode')).toBe('forensic');

    expect(toggleLocale()).toBe('vi');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('vi');
    expect(document.documentElement.getAttribute('data-locale')).toBe('vi');
    expect(document.documentElement.getAttribute('lang')).toBe('vi');

    setVisualMode('optic');
    setLocale('en');
    expect(document.documentElement.getAttribute('data-mode')).toBe('optic');
    expect(document.documentElement.getAttribute('data-locale')).toBe('en');
  });

  it('syncs attributes cleanly onto a swapped target Document', () => {
    window.localStorage.setItem(MODE_STORAGE_KEY, 'forensic');
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');

    const mockDoc = document.implementation.createHTMLDocument('swapped');
    const synced = syncAttributesFromStorage(mockDoc);

    expect(synced.mode).toBe('forensic');
    expect(synced.locale).toBe('vi');
    expect(mockDoc.documentElement.getAttribute('data-mode')).toBe('forensic');
    expect(mockDoc.documentElement.getAttribute('data-locale')).toBe('vi');
    expect(mockDoc.documentElement.getAttribute('lang')).toBe('vi');
  });

  it('guards cleanly when window.matchMedia is undefined or reduced-motion is active', () => {
    const originalMatchMedia = window.matchMedia;
    // @ts-expect-error simulating missing matchMedia in minimal JSDOM
    window.matchMedia = undefined;
    resetViewportStoreForTests();
    expect(getViewportState().reducedMotion).toBe(false);

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    resetViewportStoreForTests();
    expect(getViewportState().reducedMotion).toBe(true);

    window.matchMedia = originalMatchMedia;
  });
});
