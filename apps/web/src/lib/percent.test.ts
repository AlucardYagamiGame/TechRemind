import { describe, expect, it } from 'vitest';
import { sessionScorePercent } from './percent.ts';

describe('sessionScorePercent', () => {
  it('leaves Skipped out of the denominator', () => {
    expect(sessionScorePercent({ known: 10, total: 20, skipped: 4 })).toBe(63);
  });

  it.each([
    [1, 8, 13],
    [1, 3, 33],
    [2, 3, 67],
    [0, 5, 0],
    [5, 5, 100],
  ])('rounds %i of %i half up to %i', (known, total, percent) => {
    expect(sessionScorePercent({ known, total, skipped: 0 })).toBe(percent);
  });

  it('has no value when every Question was skipped', () => {
    expect(sessionScorePercent({ known: 0, total: 3, skipped: 3 })).toBeNull();
  });
});
