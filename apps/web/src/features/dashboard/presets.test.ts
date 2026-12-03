import { describe, expect, it } from 'vitest';
import { matchingPreset, presetOptions } from './presets.ts';

const values = (available: number) =>
  presetOptions(available).map((option) => option.value);
const enabled = (available: number) =>
  presetOptions(available)
    .filter((option) => !option.disabled)
    .map((option) => option.preset);

describe('presetOptions', () => {
  it('takes 25, 50, 75 and 100 percent of the available Questions, half up', () => {
    expect(values(40)).toEqual([10, 20, 30, 40]);
    expect(values(10)).toEqual([3, 5, 8, 10]);
  });

  it('never goes below one Question', () => {
    expect(values(1)).toEqual([1, 1, 1, 1]);
  });

  it('enables only the presets between the previous one and the available count', () => {
    expect(enabled(40)).toEqual(['easy', 'medium', 'hard', 'all']);
    expect(enabled(3)).toEqual(['easy', 'medium', 'all']);
    expect(enabled(2)).toEqual(['easy', 'all']);
    expect(enabled(1)).toEqual(['all']);
    expect(enabled(0)).toEqual([]);
  });
});

describe('matchingPreset', () => {
  it.each([
    [1, 'easy'],
    [10, 'easy'],
    [11, 'medium'],
    [20, 'medium'],
    [21, 'hard'],
    [39, 'hard'],
    [40, 'all'],
  ])('names the preset of %i out of 40 Questions', (count, preset) => {
    expect(matchingPreset(count, 40)).toBe(preset);
  });

  it('names nothing without Questions', () => {
    expect(matchingPreset(0, 0)).toBeNull();
  });
});
