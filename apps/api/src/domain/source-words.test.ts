import { describe, expect, it } from 'vitest';
import { isTakenFromSource, wordsOf } from './source-words.ts';

const source = new Set(
  wordsOf(`1. **Q:** What is hoisting in JavaScript?
Answer: Declarations move to the top of their scope.
2. Що таке замикання? Відповідь: функція разом з її оточенням.`),
);

describe('wordsOf', () => {
  it('splits Latin and Cyrillic text into lowercase words', () => {
    expect(wordsOf('Що ТАКЕ closure, x2?')).toEqual([
      'що',
      'таке',
      'closure',
      'x2',
    ]);
  });

  it('normalises compatibility characters', () => {
    expect(wordsOf('ｆｕｌｌ ﬁle')).toEqual(['full', 'file']);
  });
});

describe('isTakenFromSource', () => {
  it('accepts text with labels and numbering removed', () => {
    expect(isTakenFromSource(source, 'What is hoisting in JavaScript?')).toBe(
      true,
    );
    expect(isTakenFromSource(source, 'Що таке замикання?')).toBe(true);
  });

  it('rejects a translation', () => {
    expect(isTakenFromSource(source, 'Що таке підняття в JavaScript?')).toBe(
      false,
    );
  });

  it('rejects an invented answer', () => {
    expect(
      isTakenFromSource(source, 'Variables are created before the code runs.'),
    ).toBe(false);
  });

  it('accepts text without words', () => {
    expect(isTakenFromSource(source, '')).toBe(true);
    expect(isTakenFromSource(source, '?! ...')).toBe(true);
  });

  it('accepts exactly the minimum share and rejects below it', () => {
    const words = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
    expect(isTakenFromSource(words, 'a b c d e f g h i x')).toBe(true);
    expect(isTakenFromSource(words, 'a b c d e f g h x y')).toBe(false);
    expect(isTakenFromSource(words, 'a b x', 0.5)).toBe(true);
  });
});
