import { z } from 'zod';
import {
  batches,
  defaultTranslatorTimeoutMs,
  send,
  translationFailed,
  type Translator,
  type TranslatorOptions,
} from './translator.ts';

export interface DeeplConfig {
  apiKey: string;
}

const answerSchema = z.object({
  translations: z.array(z.object({ text: z.string() })),
});

const targetLanguage = { uk: 'UK', en: 'EN-US' } as const;

export function createDeepl(
  config: DeeplConfig,
  {
    timeoutMs = defaultTranslatorTimeoutMs,
    fetchFn = fetch,
  }: TranslatorOptions = {},
): Translator {
  const url = config.apiKey.endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';

  return {
    async translate(markups, from, to) {
      const result: string[] = [];
      for (const batch of batches(markups, 50, 100_000)) {
        const answer = await send('DeepL', () =>
          fetchFn(url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `DeepL-Auth-Key ${config.apiKey}`,
            },
            body: JSON.stringify({
              text: batch,
              source_lang: from.toUpperCase(),
              target_lang: targetLanguage[to],
              tag_handling: 'xml',
              ignore_tags: ['x'],
              preserve_formatting: true,
            }),
            signal: AbortSignal.timeout(timeoutMs),
          }),
        );
        const parsed = answerSchema.safeParse(answer);
        if (!parsed.success || parsed.data.translations.length !== batch.length)
          throw translationFailed('the DeepL answer has an unknown shape');
        result.push(...parsed.data.translations.map((item) => item.text));
      }
      return result;
    },
  };
}
