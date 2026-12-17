const QUOTE_CHARACTERS = /[`"“”„«»]/g;
const APOSTROPHE_VARIANTS = /[‘’]/g;
const WHITESPACE = /\s+/g;
const TRAILING_PUNCTUATION = /[\s?!.:;,]+$/;

export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(APOSTROPHE_VARIANTS, "'")
    .replace(QUOTE_CHARACTERS, '')
    .replace(WHITESPACE, ' ')
    .trim()
    .replace(TRAILING_PUNCTUATION, '');
}

export interface DuplicateEntry {
  id: string;
  prompt: string;
}

export interface DuplicateIndex {
  find(prompt: string): string | null;
  add(entry: DuplicateEntry): void;
}

export function createDuplicateIndex(
  entries: readonly DuplicateEntry[] = [],
): DuplicateIndex {
  const idsByKey = new Map<string, string>();

  const add = ({ id, prompt }: DuplicateEntry): void => {
    const key = normalizeText(prompt);
    if (key !== '' && !idsByKey.has(key)) idsByKey.set(key, id);
  };

  for (const entry of entries) add(entry);

  return {
    find(prompt) {
      const key = normalizeText(prompt);
      if (key === '') return null;
      return idsByKey.get(key) ?? null;
    },
    add,
  };
}
