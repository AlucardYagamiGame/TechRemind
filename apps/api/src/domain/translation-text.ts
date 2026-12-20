export interface ProtectedText {
  markup: string;
  kept: string[];
}

const keptPattern = /```[\s\S]*?```|`[^`\n]+`|^[ \t]*source:[^\n]*$|\n/gim;
const markerPattern = /<x i="(\d+)"\s*(?:\/>|><\/x>)/g;
const spacesBefore = /[ \t]+(<x i="(\d+)"\s*(?:\/>|><\/x>))/g;
const spacesAfter = /(<x i="(\d+)"\s*(?:\/>|><\/x>))[ \t]+/g;

const escapeXml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const unescapeXml = (text: string) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');

export function protectText(text: string): ProtectedText {
  const kept: string[] = [];
  let markup = '';
  let last = 0;
  for (const match of text.matchAll(keptPattern)) {
    markup += escapeXml(text.slice(last, match.index));
    markup += `<x i="${kept.length}"/>`;
    kept.push(match[0]);
    last = match.index + match[0].length;
  }
  return { markup: markup + escapeXml(text.slice(last)), kept };
}

export function restoreText(
  markup: string,
  kept: readonly string[],
): string | null {
  const atNewline = (spaced: string, marker: string, index: string) =>
    kept[Number(index)] === '\n' ? marker : spaced;
  const tidy = markup
    .replace(spacesBefore, atNewline)
    .replace(spacesAfter, atNewline);
  const used = new Set<number>();
  const pieces: string[] = [];
  let last = 0;
  for (const match of tidy.matchAll(markerPattern)) {
    const index = Number(match[1]);
    const value = kept[index];
    if (value === undefined || used.has(index)) return null;
    used.add(index);
    pieces.push(unescapeXml(tidy.slice(last, match.index)), value);
    last = match.index + match[0].length;
  }
  if (used.size !== kept.length) return null;
  pieces.push(unescapeXml(tidy.slice(last)));
  return pieces.join('').trim();
}
