import { describe, expect, it } from 'vitest';
import { effectiveStatus, type SavedStatus } from './decay.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const ttls = { knowledgeTtlDays: 14, reviewTtlDays: 30 };
const minute = 60 * 1000;
const day = 24 * 60 * minute;
const ago = (milliseconds: number) => new Date(now.getTime() - milliseconds);

describe('effectiveStatus', () => {
  it.each<[SavedStatus, number, SavedStatus]>([
    ['known', 13 * day, 'known'],
    ['known', 14 * day - minute, 'known'],
    ['known', 14 * day, 'for_review'],
    ['known', 30 * day - minute, 'for_review'],
    ['known', 30 * day, 'unknown'],
    ['for_review', 29 * day, 'for_review'],
    ['for_review', 30 * day, 'unknown'],
    ['unknown', 0, 'unknown'],
  ])('a saved %s answer of age %i ms is %s now', (saved, age, expected) => {
    expect(effectiveStatus(saved, ago(age), now, ttls)).toBe(expected);
  });

  it('uses the given periods, not fixed ones', () => {
    const short = { knowledgeTtlDays: 1, reviewTtlDays: 2 };

    expect(effectiveStatus('known', ago(day), now, short)).toBe('for_review');
    expect(effectiveStatus('known', ago(2 * day), now, short)).toBe('unknown');
  });
});
