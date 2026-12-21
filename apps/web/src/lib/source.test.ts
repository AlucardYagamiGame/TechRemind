import { describe, expect, it } from 'vitest';
import { splitSource } from './source.ts';

describe('splitSource', () => {
  it('takes the Source line off the end of the text', () => {
    expect(
      splitSource('Scope\nSource: https://developer.mozilla.org/docs'),
    ).toEqual({ text: 'Scope', source: 'https://developer.mozilla.org/docs' });
  });

  it('keeps the text when the link is not http or https', () => {
    const text = 'Scope\nSource: javascript:alert(1)';
    expect(splitSource(text)).toEqual({ text, source: null });
  });
});
