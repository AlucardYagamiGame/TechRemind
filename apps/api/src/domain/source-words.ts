const WORD = /[\p{L}\p{N}]+/gu;

export function wordsOf(text: string): string[] {
  return text.normalize('NFKC').toLowerCase().match(WORD) ?? [];
}

export function isTakenFromSource(
  sourceWords: ReadonlySet<string>,
  text: string,
  minShare = 0.9,
): boolean {
  const words = wordsOf(text);
  if (words.length === 0) return true;
  const found = words.filter((word) => sourceWords.has(word)).length;
  return found / words.length >= minShare;
}
