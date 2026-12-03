export type DifficultyPreset = 'easy' | 'medium' | 'hard' | 'all';

export interface PresetOption {
  preset: DifficultyPreset;
  value: number;
  disabled: boolean;
}

export function presetOptions(available: number): PresetOption[] {
  const share = (part: number) =>
    Math.max(1, Math.floor(part * available + 0.5));
  const easy = share(0.25);
  const medium = share(0.5);
  const hard = share(0.75);
  const isBetween = (value: number, previous: number) =>
    value > previous && value < available;

  return [
    { preset: 'easy', value: easy, disabled: !isBetween(easy, 0) },
    { preset: 'medium', value: medium, disabled: !isBetween(medium, easy) },
    { preset: 'hard', value: hard, disabled: !isBetween(hard, medium) },
    { preset: 'all', value: share(1), disabled: available === 0 },
  ];
}

export function matchingPreset(
  count: number,
  available: number,
): DifficultyPreset | null {
  if (available === 0) return null;
  if (count >= available) return 'all';

  const match = presetOptions(available).find(
    (option) => option.preset !== 'all' && count <= option.value,
  );
  return match?.preset ?? 'hard';
}
