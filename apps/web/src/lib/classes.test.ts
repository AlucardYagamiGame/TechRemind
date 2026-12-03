import { describe, expect, it } from 'vitest';
import { classes } from './classes.ts';

describe('classes', () => {
  it('joins the parts with one space', () => {
    expect(classes('flex gap-2', 'text-sm')).toBe('flex gap-2 text-sm');
  });

  it('leaves out empty and absent parts', () => {
    expect(classes('flex', '', false, null, undefined)).toBe('flex');
  });
});
