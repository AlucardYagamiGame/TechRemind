const sourceLine = /(?:^|\n)[ \t]*source:[ \t]*(\S+)[ \t]*$/i;

export const generatedSource = 'generated';

export interface SplitSource {
  text: string;
  source: string | null;
}

function isWebUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value);
    return (protocol === 'http:' || protocol === 'https:') && hostname !== '';
  } catch {
    return false;
  }
}

export function normalizeSource(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.toLowerCase() === generatedSource) return generatedSource;
  return isWebUrl(trimmed) ? trimmed : null;
}

export function sourceName(url: string): string {
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, '');
  const path = pathname.replace(/\/+$/, '');
  try {
    return host + decodeURIComponent(path);
  } catch {
    return host + path;
  }
}

export function splitSource(text: string): SplitSource {
  const match = sourceLine.exec(text);
  const source = match === null ? null : normalizeSource(match[1]!);
  if (match === null || source === null) return { text, source: null };
  return { text: text.slice(0, match.index).trimEnd(), source };
}
