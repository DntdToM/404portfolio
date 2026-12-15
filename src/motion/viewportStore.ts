import { useSyncExternalStore } from 'react';
import type { Locale, VisualMode } from '@/i18n/types';

export interface ViewportState {
  mode: VisualMode;
  locale: Locale;
  reducedMotion: boolean;
}

export const MODE_STORAGE_KEY = 'ov-mode';
export const LOCALE_STORAGE_KEY = 'ov-locale';

const SERVER_SNAPSHOT: ViewportState = {
  mode: 'optic',
  locale: 'en',
  reducedMotion: false,
};

let currentState: ViewportState = { ...SERVER_SNAPSHOT };
let initialized = false;
const listeners = new Set<() => void>();

function readSafeStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSafeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function applyStateToDocument(state: ViewportState, doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc?.documentElement) return;
  const root = targetDoc.documentElement;
  root.setAttribute('data-mode', state.mode);
  root.setAttribute('data-locale', state.locale);
  root.setAttribute('lang', state.locale);
}

export function syncAttributesFromStorage(doc?: Document): ViewportState {
  if (typeof window === 'undefined') {
    return SERVER_SNAPSHOT;
  }

  const storedMode = readSafeStorage(MODE_STORAGE_KEY);
  const storedLocale = readSafeStorage(LOCALE_STORAGE_KEY);

  const mode: VisualMode = storedMode === 'forensic' ? 'forensic' : 'optic';
  const locale: Locale = storedLocale === 'vi' ? 'vi' : 'en';
  const reducedMotion = detectReducedMotion();

  if (
    currentState.mode !== mode ||
    currentState.locale !== locale ||
    currentState.reducedMotion !== reducedMotion
  ) {
    currentState = { mode, locale, reducedMotion };
  }

  initialized = true;
  applyStateToDocument(currentState, doc);
  return currentState;
}

function ensureInitialized(): void {
  if (typeof window === 'undefined' || initialized) return;
  syncAttributesFromStorage();

  if (typeof window.matchMedia === 'function') {
    try {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => {
        const nextReduced = Boolean(mql?.matches);
        if (nextReduced !== currentState.reducedMotion) {
          currentState = { ...currentState, reducedMotion: nextReduced };
          emit();
        }
      };
      mql?.addEventListener?.('change', onChange);
    } catch {
      // Safe fallback in partial JSDOM environments
    }
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getViewportState(): ViewportState {
  ensureInitialized();
  return typeof window === 'undefined' ? SERVER_SNAPSHOT : currentState;
}

export function subscribeViewport(listener: () => void): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setVisualMode(mode: VisualMode): void {
  ensureInitialized();
  if (currentState.mode === mode) {
    applyStateToDocument(currentState);
    return;
  }
  currentState = { ...currentState, mode };
  writeSafeStorage(MODE_STORAGE_KEY, mode);
  applyStateToDocument(currentState);
  emit();
}

export function toggleVisualMode(): VisualMode {
  const next: VisualMode = getViewportState().mode === 'optic' ? 'forensic' : 'optic';
  setVisualMode(next);
  return next;
}

export function setLocale(locale: Locale): void {
  ensureInitialized();
  if (currentState.locale === locale) {
    applyStateToDocument(currentState);
    return;
  }
  currentState = { ...currentState, locale };
  writeSafeStorage(LOCALE_STORAGE_KEY, locale);
  applyStateToDocument(currentState);
  emit();
}

export function toggleLocale(): Locale {
  const next: Locale = getViewportState().locale === 'en' ? 'vi' : 'en';
  setLocale(next);
  return next;
}

export function resetViewportStoreForTests(): void {
  currentState = { ...SERVER_SNAPSHOT };
  initialized = false;
  listeners.clear();
}

export function useViewportState(): ViewportState {
  return useSyncExternalStore(subscribeViewport, getViewportState, () => SERVER_SNAPSHOT);
}
