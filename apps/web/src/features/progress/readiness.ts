import { sessionScorePercent } from '../../lib/percent.ts';

export const readiness = (known: number, total: number) =>
  sessionScorePercent({ known, total, skipped: 0 }) ?? 0;
