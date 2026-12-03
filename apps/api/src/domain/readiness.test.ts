import { describe, expect, it } from 'vitest';
import { roundPercent } from './percent.ts';
import { readinessPercent, type SavedProgress } from './readiness.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const ttls = { knowledgeTtlDays: 14, reviewTtlDays: 30 };
const day = 24 * 60 * 60 * 1000;

const known = (count: number, daysAgo = 0): SavedProgress[] =>
  Array.from({ length: count }, () => ({
    status: 'known',
    statusUpdatedAt: new Date(now.getTime() - daysAgo * day),
  }));

describe('roundPercent', () => {
  it.each([
    [12, 40, 30],
    [11, 40, 28],
    [5, 8, 63],
    [1, 3, 33],
    [2, 3, 67],
    [40, 40, 100],
    [0, 40, 0],
    [0, 0, 0],
  ])('%i of %i is %i percent', (part, total, expected) => {
    expect(roundPercent(part, total)).toBe(expected);
  });
});

describe('readinessPercent', () => {
  it('drops from 30 to 28 when one of 12 Known answers out of 40 Questions decays', () => {
    expect(readinessPercent(known(12), 40, now, ttls)).toBe(30);
    expect(
      readinessPercent([...known(11), ...known(1, 14)], 40, now, ttls),
    ).toBe(28);
  });

  it('does not count For Review and Unknown', () => {
    const statusUpdatedAt = now;

    expect(
      readinessPercent(
        [
          ...known(1),
          { status: 'for_review', statusUpdatedAt },
          { status: 'unknown', statusUpdatedAt },
        ],
        4,
        now,
        ttls,
      ),
    ).toBe(25);
  });
});
