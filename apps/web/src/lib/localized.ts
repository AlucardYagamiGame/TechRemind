import type { LocalizedText } from '../../../api/src/topics/service.ts';
import type { Language } from './language.ts';

export function pickText(text: LocalizedText, language: Language): string {
  const other = language === 'uk' ? 'en' : 'uk';
  return text[language] !== '' ? text[language] : text[other];
}
