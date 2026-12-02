import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectLanguage, readStoredLanguage, storeLanguage, type Language } from '../lib/language.ts';
import { I18nContext, translate, type I18n } from './I18nContext.ts';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setCurrentLanguage] = useState<Language>(
    () => readStoredLanguage() ?? detectLanguage(navigator.languages),
  );

  // Screen readers and the browser need to know the language of the page.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Only a choice made by the person is saved, not the detected default.
  const setLanguage = useCallback((next: Language) => {
    storeLanguage(next);
    setCurrentLanguage(next);
  }, []);

  const value = useMemo<I18n>(
    () => ({ language, setLanguage, t: (key, params) => translate(language, key, params) }),
    [language, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
