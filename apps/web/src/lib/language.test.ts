import { describe, expect, it, vi } from 'vitest';
import {
  detectLanguage,
  languageStorageKey,
  readStoredLanguage,
  storeLanguage,
} from './language.ts';

describe('detectLanguage', () => {
  it('takes the first browser language that is uk or en', () => {
    expect(detectLanguage(['de', 'uk-UA', 'en'])).toBe('uk');
    expect(detectLanguage(['en-GB', 'uk'])).toBe('en');
  });

  it('falls back to en', () => {
    expect(detectLanguage(['fr'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });
});

describe('stored language', () => {
  it('reads back a saved choice and ignores other values', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });

    storeLanguage('uk');
    expect(readStoredLanguage()).toBe('uk');

    store.set(languageStorageKey, 'de');
    expect(readStoredLanguage()).toBeUndefined();
  });

  it('works when localStorage throws', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });

    expect(() => storeLanguage('uk')).not.toThrow();
    expect(readStoredLanguage()).toBeUndefined();
  });
});
