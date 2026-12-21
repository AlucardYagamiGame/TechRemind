import { describe, expect, it } from 'vitest';
import { presetOptions } from './presets.ts';

const values = (available: number) =>
  presetOptions(available).map((option) => option.value);

describe('presetOptions', () => {
  it('takes 25, 50, 75 and 100 percent of the available Questions, half up', () => {
    expect(values(40)).toEqual([10, 20, 30, 40]);
    expect(values(10)).toEqual([3, 5, 8, 10]);
  });
});
