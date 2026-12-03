import { effectiveStatus, type DecayTtls, type SavedStatus } from './decay.ts';
import { roundPercent } from './percent.ts';

export interface SavedProgress {
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export function readinessPercent(
  progress: SavedProgress[],
  questionCount: number,
  now: Date,
  ttls: DecayTtls,
): number {
  const known = progress.filter(
    (item) =>
      effectiveStatus(item.status, item.statusUpdatedAt, now, ttls) === 'known',
  );
  return roundPercent(known.length, questionCount);
}
