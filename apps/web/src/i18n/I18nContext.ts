import { createContext } from 'react';
import type { Language } from '../lib/language.ts';
import { en, type MessageKey } from './en.ts';
import { uk } from './uk.ts';

export const dictionaries: Record<Language, Record<MessageKey, string>> = {
  en,
  uk,
};

export type MessageParams = Record<string, string | number>;

export function translate(
  language: Language,
  key: MessageKey,
  params: MessageParams = {},
): string {
  return dictionaries[language][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) =>
      name in params ? String(params[name]) : placeholder,
  );
}

export interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey, params?: MessageParams) => string;
}

export const I18nContext = createContext<I18n | null>(null);
