import { en } from './en';
import { vi } from './vi';
import type { Locale, TranslationDictionary } from './types';

export type { Locale, TranslationDictionary, VisualMode } from './types';
export { en, vi };

export const dictionaries: Record<Locale, TranslationDictionary> = {
  en,
  vi,
};

export function getDictionary(locale: Locale): TranslationDictionary {
  return locale === 'vi' ? vi : en;
}
