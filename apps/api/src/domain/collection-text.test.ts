import { describe, expect, it } from 'vitest';
import {
  formatCollectionText,
  looksLikeQuestions,
  parseCollectionText,
  type CollectionTextItem,
} from './collection-text.ts';

const MAX = 5000;

function parse(lines: string[], maxFieldLength = MAX) {
  return parseCollectionText(lines.join('\n'), { maxFieldLength });
}

describe('parseCollectionText: language line', () => {
  it('reads uk and en', () => {
    expect(parse(['lang: uk', '## Q', 'A']).language).toBe('uk');
    expect(parse(['lang: en', '## Q', 'A']).language).toBe('en');
  });

  it('reports a missing language on the first text line', () => {
    expect(parse(['## Q', 'A'])).toEqual({
      language: null,
      items: [],
      errors: [{ line: 1, code: 'missing_language' }],
    });
    expect(parse(['', 'Hello', '## Q', 'A']).errors).toEqual([
      { line: 2, code: 'missing_language' },
    ]);
  });
});

describe('parseCollectionText: questions', () => {
  it('parses several questions with their line numbers', () => {
    const result = parse([
      'lang: en',
      '## What is a closure?',
      'A function with its lexical scope.',
      '',
      '## What is a promise?',
      'An object for a future value.',
    ]);
    expect(result).toEqual({
      language: 'en',
      items: [
        {
          line: 2,
          prompt: 'What is a closure?',
          answer: 'A function with its lexical scope.',
          explanation: '',
        },
        {
          line: 5,
          prompt: 'What is a promise?',
          answer: 'An object for a future value.',
          explanation: '',
        },
      ],
      errors: [],
    });
  });

  it('keeps a multi-line answer with inner blank lines and removes the outer ones', () => {
    const result = parse([
      'lang: en',
      '## Q',
      '',
      'First line.',
      '',
      '  indented line',
      'Last line.',
      '',
      '',
      '## Next',
      'A',
    ]);
    expect(result.items[0]?.answer).toBe(
      'First line.\n\n  indented line\nLast line.',
    );
  });
});

describe('parseCollectionText: explanation', () => {
  it('reads an explanation after the answer', () => {
    const result = parse([
      'lang: en',
      '## Q',
      'Answer.',
      'Explanation: Because of scope.',
    ]);
    expect(result.items[0]).toMatchObject({
      answer: 'Answer.',
      explanation: 'Because of scope.',
    });
  });
});

describe('parseCollectionText: code blocks', () => {
  it('keeps headings and Explanation inside a fenced block as answer text', () => {
    const result = parse([
      'lang: en',
      '## Q',
      'Example:',
      '```js',
      '## not a question',
      'Explanation: not an explanation',
      '```',
      'After the code.',
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.answer).toBe(
      'Example:\n```js\n## not a question\nExplanation: not an explanation\n```\nAfter the code.',
    );
  });
});

describe('parseCollectionText: errors', () => {
  it('reports text before the first question and keeps parsing', () => {
    const result = parse(['lang: en', 'stray text', '', '## Q', 'A']);
    expect(result.errors).toEqual([{ line: 2, code: 'text_outside_question' }]);
    expect(result.items).toHaveLength(1);
  });

  it('reports an empty prompt and drops that question only', () => {
    const result = parse(['lang: en', '## ', 'A', '## Good', 'B']);
    expect(result.errors).toEqual([{ line: 2, code: 'empty_prompt' }]);
    expect(result.items.map((item) => item.prompt)).toEqual(['Good']);
  });

  it('reports an empty answer and drops that question only', () => {
    const result = parse(['lang: en', '## Empty', '', '## Good', 'B']);
    expect(result.errors).toEqual([{ line: 2, code: 'empty_answer' }]);
    expect(result.items.map((item) => item.prompt)).toEqual(['Good']);
  });

  it('reports a field over the length limit', () => {
    const result = parse(
      [
        'lang: en',
        '## 123456',
        'answer',
        'Explanation: explanation',
        '## ok',
        'short',
      ],
      5,
    );
    expect(result.errors).toEqual([
      { line: 2, code: 'prompt_too_long' },
      { line: 2, code: 'answer_too_long' },
      { line: 2, code: 'explanation_too_long' },
    ]);
    expect(result.items.map((item) => item.prompt)).toEqual(['ok']);
  });

  it('rejects the whole file when a line has a NUL character', () => {
    const nul = String.fromCharCode(0);
    const result = parse(['lang: en', '## Q', `bad${nul}line`, '## Q2', 'A']);
    expect(result).toEqual({
      language: null,
      items: [],
      errors: [{ line: 3, code: 'invalid_character' }],
    });
  });
});

describe('parseCollectionText: bold questions', () => {
  it.each([
    ['**What is hoisting?**', 'What is hoisting?'],
    ['** What is hoisting? **', 'What is hoisting?'],
    ['__What is hoisting?__', 'What is hoisting?'],
    ['**Closures**', 'Closures'],
  ])('unwraps %s', (heading, prompt) => {
    expect(parse(['lang: en', `## ${heading}`, 'A']).items[0]?.prompt).toBe(
      prompt,
    );
  });

  it.each([
    ['**var** or **let**?'],
    ['What does **kwargs do?'],
    ['__init__'],
    ['__proto__'],
    ['****'],
  ])('keeps %s as it is', (heading) => {
    expect(parse(['lang: en', `## ${heading}`, 'A']).items[0]?.prompt).toBe(
      heading,
    );
  });
});

describe('formatCollectionText', () => {
  const reparse = (items: CollectionTextItem[]) =>
    parseCollectionText(formatCollectionText('en', items), {
      maxFieldLength: MAX,
    });

  it('gives back the same items when parsed', () => {
    const items = [
      { prompt: 'Q1', answer: 'Line 1\n\nLine 2', explanation: 'E1\nE2' },
      {
        prompt: 'Q2',
        answer: '```js\n## not a question\nExplanation: code\n```',
        explanation: '',
      },
      {
        prompt: 'Q3',
        answer: 'A3',
        explanation: '~~~\n## inside\n~~~',
      },
    ];
    expect(reparse(items)).toEqual({
      language: 'en',
      errors: [],
      items: items.map((item, index) => ({
        line: expect.any(Number) as number,
        ...item,
        explanation: index === 1 ? '' : item.explanation,
      })),
    });
  });
});

describe('looksLikeQuestions', () => {
  it.each([
    ['1. What is hoisting?\nDeclarations move up.', true],
    ['\n  Що таке замикання?  \n\nФункція з оточенням.\n', true],
    ['sdfdsfewefwf', false],
    ['What is hoisting?', false],
    ['Explain closures.\nA function with its scope.', false],
    ['What is hoisting?\n   \n', false],
  ])('%j gives %s', (text, expected) => {
    expect(looksLikeQuestions(text)).toBe(expected);
  });
});
