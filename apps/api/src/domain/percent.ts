export function roundPercent(part: number, total: number): number {
  if (total === 0) return 0;
  return Math.floor((part * 200 + total) / (total * 2));
}
