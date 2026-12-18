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

  it('removes backticks and double quotes', () => {
    expect(normalizeText('What does `map` return?')).toBe(
      'what does map return',
    );
    expect(normalizeText('What is “this”?')).toBe('what is this');
    expect(normalizeText('What is «this»?')).toBe('what is this');
  });

  it('treats the typographic apostrophe like the plain one', () => {
    expect(normalizeText('What’s a closure?')).toBe(
      normalizeText("What's a closure?"),
    );
  });

  it('applies Unicode compatibility normalisation', () => {
    expect(normalizeText('ＪＳ')).toBe('js');
    expect(normalizeText('a\u00a0b')).toBe('a b');
  });

  it('lowercases Ukrainian text', () => {
    expect(normalizeText('Що Таке Замикання?')).toBe('що таке замикання');
  });

  it('keeps punctuation inside the text', () => {
    expect(normalizeText('What is C++?')).toBe('what is c++');
    expect(normalizeText('What is C#?')).toBe('what is c#');
    expect(normalizeText('What is C++?')).not.toBe(
      normalizeText('What is C#?'),
    );
    expect(normalizeText('What is Node.js?')).toBe('what is node.js');
  });

  it('gives an empty string for blank or punctuation-only input', () => {
    expect(normalizeText('   ')).toBe('');
    expect(normalizeText(' ?! ')).toBe('');
    expect(normalizeText('')).toBe('');
  });
});

describe('createDuplicateIndex', () => {
  it('finds an existing prompt that is equal after normalising', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
    ]);
    expect(index.find('  what IS a closure ')).toBe('q1');
  });

  it('returns null when there is no equal prompt', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
    ]);
    expect(index.find('What is a promise?')).toBeNull();
  });

  it('does not treat a longer or shorter text as equal', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
    ]);
    expect(index.find('What is a closure in JavaScript?')).toBeNull();
    expect(index.find('closure')).toBeNull();
  });

  it('starts empty when no entries are given', () => {
    expect(createDuplicateIndex().find('anything')).toBeNull();
  });

  it('finds an entry added later, so items of one file can be compared', () => {
    const index = createDuplicateIndex();
    expect(index.find('What is a closure?')).toBeNull();
    index.add({ id: 'line-3', prompt: 'What is a closure?' });
    expect(index.find('what is a closure')).toBe('line-3');
  });

  it('keeps the first id when two entries are equal', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
      { id: 'q2', prompt: 'what is a closure' },
    ]);
    expect(index.find('What is a closure?')).toBe('q1');
  });

  it('returns the id of the entry itself, so an edit can ignore its own text', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'What is a closure?' },
    ]);
    expect(index.find('What is a closure?')).toBe('q1');
  });

  it('never matches blank prompts, such as a missing language', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: '' },
      { id: 'q2', prompt: '   ' },
    ]);
    expect(index.find('')).toBeNull();
    expect(index.find('  ?  ')).toBeNull();
  });

  it('does not match across unrelated texts in another language', () => {
    const index = createDuplicateIndex([
      { id: 'q1', prompt: 'Що таке замикання?' },
    ]);
    expect(index.find('що ТАКЕ замикання')).toBe('q1');
    expect(index.find('What is a closure?')).toBeNull();
  });
});
