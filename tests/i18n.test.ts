import { describe, expect, it } from 'vitest';
import { en, getDictionary, vi as viDict } from '@/i18n';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
      expect(typeof v).toBe('string');
      expect((v as string).trim().length).toBeGreaterThan(0);
    }
  }
  return keys.sort();
}

describe('i18n bilingual parity', () => {
  it('maintains identical keys and non-empty strings between en and vi', () => {
    const enKeys = collectLeafKeys(en as unknown as Record<string, unknown>);
    const viKeys = collectLeafKeys(viDict as unknown as Record<string, unknown>);
    expect(viKeys).toEqual(enKeys);
  });

  it('returns the requested dictionary via getDictionary', () => {
    expect(getDictionary('en').hud.modeOptic).toBe('OPTIC');
    expect(getDictionary('vi').hud.navArchive).toBe('BẢN PHIM');
  });
});
