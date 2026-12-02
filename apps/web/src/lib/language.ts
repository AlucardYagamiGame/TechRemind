// Which interface language to use. Pure helpers, no React.
import type { Language } from '../../../api/src/email/templates.ts';

export type { Language };

export const languageStorageKey = 'techremind.language';

// The first browser language that starts with `uk` or `en`, else `en`.
export function detectLanguage(browserLanguages: readonly string[]): Language {
  for (const tag of browserLanguages) {
    const code = tag.toLowerCase();
    if (code.startsWith('uk')) return 'uk';
    if (code.startsWith('en')) return 'en';
  }
  return 'en';
}

// localStorage can throw (private window, blocked site data): the app then works without it.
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
    // Not saved: the choice lasts until the page is reloaded.
  }
}
