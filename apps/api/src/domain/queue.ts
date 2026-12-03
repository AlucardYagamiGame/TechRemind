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
  new: 1,
  known: 2,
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

  return shuffle(unique, random)
    .sort(
      (a, b) =>
        priority[a.status] - priority[b.status] ||
        statusTime(a) - statusTime(b),
    )
    .slice(0, count);
}
