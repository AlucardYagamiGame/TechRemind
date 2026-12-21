import { describe, expect, it } from 'vitest';
import { createDuplicateIndex, normalizeText } from './duplicate.ts';

describe('normalizeText', () => {
  it('lowercases and trims', () => {
    expect(normalizeText('  What Is A Closure  ')).toBe('what is a closure');
  });

  it('collapses runs of whitespace, tabs and line breaks', () => {
    expect(normalizeText('what  is\ta\n closure')).toBe('what is a closure');
  });

  it('removes trailing punctuation and the spaces before it', () => {
    expect(normalizeText('What is a closure ?')).toBe('what is a closure');
    expect(normalizeText('What is a closure?!')).toBe('what is a closure');
    expect(normalizeText('Explain closures.')).toBe('explain closures');
  });
});

describe('createDuplicateIndex', () => {
  it('finds an existing prompt that is equal after normalising', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
    ]);
    expect(index.find('  what IS a closure ')).toBe('q1');
  });

  it('never matches blank prompts, such as a missing language', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: '' },
      { id: 'q2', prompt: '   ' },
    ]);
    expect(index.find('')).toBeNull();
    expect(index.find('  ?  ')).toBeNull();
  });
});
