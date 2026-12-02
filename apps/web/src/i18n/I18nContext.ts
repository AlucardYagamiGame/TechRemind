// The shape of the i18n context and the text lookup. The provider is in I18nProvider.tsx.
import { createContext } from 'react';
import type { Language } from '../lib/language.ts';
import { en, type MessageKey } from './en.ts';
import { uk } from './uk.ts';

export const dictionaries: Record<Language, Record<MessageKey, string>> = { en, uk };

export type MessageParams = Record<string, string | number>;

// A placeholder without a value stays as it is, so a screen can split the text on it
// (for example to show the email in bold).
export function translate(language: Language, key: MessageKey, params: MessageParams = {}): string {
  return dictionaries[language][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

export interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey, params?: MessageParams) => string;
}

export const I18nContext = createContext<I18n | null>(null);
