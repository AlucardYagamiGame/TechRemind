export function classes(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}
