export interface SessionCounts {
  known: number;
  total: number;
  skipped: number;
}

export function sessionScorePercent({
  known,
  total,
  skipped,
}: SessionCounts): number | null {
  const answered = total - skipped;
  if (answered === 0) return null;
  return Math.floor((known * 200 + answered) / (answered * 2));
}
