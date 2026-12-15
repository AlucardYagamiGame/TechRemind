import type { SavedStatus } from './decay.ts';

export type QuestionStatus = SavedStatus | 'new';

export interface QueueCandidate {
  id: string;
  status: QuestionStatus;
  statusUpdatedAt: Date | null;
}

const priority: Record<QuestionStatus, number> = {
  for_review: 0,
  unknown: 0,
  new: 0,
  known: 1,
};

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [result[last], result[pick]] = [result[pick], result[last]];
  }
  return result;
}

function statusTime(candidate: QueueCandidate): number {
  return candidate.statusUpdatedAt?.getTime() ?? 0;
}

function compare(a: QueueCandidate, b: QueueCandidate): number {
  const byPriority = priority[a.status] - priority[b.status];
  if (byPriority !== 0 || a.status !== 'known') {
    return byPriority;
  }
  return statusTime(a) - statusTime(b);
}

export function buildQueue<T extends QueueCandidate>(
  candidates: readonly T[],
  count: number,
  random: () => number,
): T[] {
  const unique = [
    ...new Map(
      candidates.map((candidate) => [candidate.id, candidate]),
    ).values(),
  ];

  return shuffle(unique, random).sort(compare).slice(0, count);
}
