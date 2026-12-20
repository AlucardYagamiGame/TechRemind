import { describe, expect, it } from 'vitest';
import { sourceName, splitSource } from './source.ts';

describe('splitSource', () => {
  it('takes the Source line off the end of the text', () => {
    expect(
      splitSource('Scope\nSource: https://developer.mozilla.org/docs'),
    ).toEqual({ text: 'Scope', source: 'https://developer.mozilla.org/docs' });
  });

  it('reads a Source line that is the whole text, in any case', () => {
    expect(splitSource('source:   http://example.org/a  ')).toEqual({
      text: '',
      source: 'http://example.org/a',
    });
  });

  it('gives no source when there is no Source line', () => {
    expect(splitSource('Scope')).toEqual({ text: 'Scope', source: null });
  });

  it('keeps the text when the Source line is not the last line', () => {
    const text = 'Source: https://example.org\nMore text';
    expect(splitSource(text)).toEqual({ text, source: null });
  });

  it('reads generated as a Source, in any case', () => {
    expect(splitSource('Scope\nSource: Generated')).toEqual({
      text: 'Scope',
      source: 'generated',
    });
  });

  it('keeps the text when the link is not http or https', () => {
    const text = 'Scope\nSource: javascript:alert(1)';
    expect(splitSource(text)).toEqual({ text, source: null });
  });
});

describe('sourceName', () => {
  it('shows the site and the page path without the scheme', () => {
    expect(
      sourceName(
        'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Data_structures',
      ),
    ).toBe(
      'developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Data_structures',
    );
  });

  it('drops www, a trailing slash, the query and the hash', () => {
    expect(sourceName('https://www.example.org/docs/?a=1#part')).toBe(
      'example.org/docs',
    );
  });
});
