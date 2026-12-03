export type SavedStatus = 'known' | 'unknown' | 'for_review';

export interface DecayTtls {
  knowledgeTtlDays: number;
  reviewTtlDays: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function effectiveStatus(
  status: SavedStatus,
  statusUpdatedAt: Date,
  now: Date,
  ttls: DecayTtls,
): SavedStatus {
  const age = now.getTime() - statusUpdatedAt.getTime();
  if (status === 'unknown' || age >= ttls.reviewTtlDays * DAY_MS)
    return 'unknown';
  if (status === 'known' && age >= ttls.knowledgeTtlDays * DAY_MS)
    return 'for_review';
  return status;
}
