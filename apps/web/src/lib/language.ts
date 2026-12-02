import type { Language } from '../../../api/src/email/templates.ts';

export type { Language };

export const languageStorageKey = 'techremind.language';

export function detectLanguage(browserLanguages: readonly string[]): Language {
  for (const tag of browserLanguages) {
    const code = tag.toLowerCase();
    if (code.startsWith('uk')) return 'uk';
    if (code.startsWith('en')) return 'en';
  }
  return 'en';
}

export function readStoredLanguage(): Language | undefined {
  try {
    const stored = window.localStorage.getItem(languageStorageKey);
    return stored === 'uk' || stored === 'en' ? stored : undefined;
  } catch {
    return undefined;
  }
}

export function storeLanguage(language: Language): void {
  try {
    window.localStorage.setItem(languageStorageKey, language);
  } catch {
    return;
  }
}
