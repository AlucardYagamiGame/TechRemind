import { describe, expect, it } from 'vitest';
import {
  formatCollectionText,
  looksLikeQuestions,
  maxParseErrors,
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

  it('ignores case and spaces around the language', () => {
    expect(parse(['  LANG:   EN  ', '## Q', 'A']).language).toBe('en');
  });

  it('skips blank lines before the language line', () => {
    const result = parse(['', '  ', 'lang: en', '## Q', 'A']);
    expect(result.language).toBe('en');
    expect(result.items[0]?.line).toBe(4);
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

  it('reports a missing language for an empty or blank file', () => {
    expect(parse([]).errors).toEqual([{ line: 1, code: 'missing_language' }]);
    expect(parse(['  ', '']).errors).toEqual([
      { line: 1, code: 'missing_language' },
    ]);
  });

  it('reports an unknown or empty language and parses nothing', () => {
    expect(parse(['lang: de', '## Q', 'A'])).toEqual({
      language: null,
      items: [],
      errors: [{ line: 1, code: 'unknown_language' }],
    });
    expect(parse(['lang:', '## Q', 'A']).errors).toEqual([
      { line: 1, code: 'unknown_language' },
    ]);
  });
});

describe('parseCollectionText: line endings and the start of the file', () => {
  it('accepts CRLF and CR line endings', () => {
    const crlf = parseCollectionText('lang: en\r\n## Q1\r\nA1\r\n## Q2\r\nA2', {
      maxFieldLength: MAX,
    });
    expect(crlf.items.map((item) => item.answer)).toEqual(['A1', 'A2']);
    const cr = parseCollectionText('lang: en\r## Q1\rA1', {
      maxFieldLength: MAX,
    });
    expect(cr.items).toHaveLength(1);
  });

  it('ignores a byte order mark at the start', () => {
    const bom = String.fromCharCode(0xfeff);
    const result = parseCollectionText(`${bom}lang: en\n## Q\nA`, {
      maxFieldLength: MAX,
    });
    expect(result.language).toBe('en');
    expect(result.items).toHaveLength(1);
  });

  it('ignores a title line before the first question', () => {
    const result = parse([
      'lang: en',
      '# My JavaScript notes',
      '',
      '## Q',
      'A',
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items).toEqual([
      { line: 4, prompt: 'Q', answer: 'A', explanation: '' },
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

  it('keeps Ukrainian text', () => {
    const result = parse([
      'lang: uk',
      '## Що таке замикання?',
      'Функція зі scope.',
    ]);
    expect(result.items[0]).toMatchObject({
      prompt: 'Що таке замикання?',
      answer: 'Функція зі scope.',
    });
  });

  it('trims the prompt and accepts a tab after the hashes', () => {
    const result = parse(['lang: en', '##\t  Spaced prompt   ', 'A']);
    expect(result.items[0]?.prompt).toBe('Spaced prompt');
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

  it('treats deeper headings and hash signs as answer text', () => {
    const result = parse([
      'lang: en',
      '## Q',
      '### Subheading',
      '#hashtag and ##no-space',
      '# Not a title here',
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items[0]?.answer).toBe(
      '### Subheading\n#hashtag and ##no-space\n# Not a title here',
    );
  });

  it('keeps HTML as plain text', () => {
    const result = parse([
      'lang: en',
      '## <b>Q</b>',
      '<script>alert(1)</script>',
    ]);
    expect(result.items[0]).toMatchObject({
      prompt: '<b>Q</b>',
      answer: '<script>alert(1)</script>',
    });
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

  it('reads a multi-line explanation until the next question', () => {
    const result = parse([
      'lang: en',
      '## Q1',
      'A1',
      'explanation:',
      'Line one.',
      '',
      'Line two.',
      '## Q2',
      'A2',
    ]);
    expect(result.items[0]?.explanation).toBe('Line one.\n\nLine two.');
    expect(result.items[1]).toMatchObject({ answer: 'A2', explanation: '' });
  });

  it('treats a second Explanation line as explanation text', () => {
    const result = parse([
      'lang: en',
      '## Q',
      'A',
      'Explanation: One.',
      'Explanation: Two.',
    ]);
    expect(result.items[0]?.explanation).toBe('One.\nExplanation: Two.');
  });

  it('does not start an explanation in the middle of a line', () => {
    const result = parse(['lang: en', '## Q', 'See Explanation: below.']);
    expect(result.items[0]).toMatchObject({
      answer: 'See Explanation: below.',
      explanation: '',
    });
  });

  it('reports an answer that is empty because only an explanation is given', () => {
    const result = parse(['lang: en', '## Q', 'Explanation: Only this.']);
    expect(result.items).toEqual([]);
    expect(result.errors).toEqual([{ line: 2, code: 'empty_answer' }]);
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

  it('supports tilde fences and a longer closing fence', () => {
    const tilde = parse(['lang: en', '## Q', '~~~', '## x', '~~~', 'End']);
    expect(tilde.items).toHaveLength(1);
    const longer = parse(['lang: en', '## Q', '```', '## x', '`````', 'End']);
    expect(longer.items).toHaveLength(1);
    expect(longer.errors).toEqual([]);
  });

  it('does not close a fence with a shorter or different fence', () => {
    const result = parse([
      'lang: en',
      '## Q',
      '````',
      '```',
      '~~~~',
      '## inside',
    ]);
    expect(result.items).toEqual([]);
    expect(result.errors).toEqual([{ line: 3, code: 'unclosed_code_block' }]);
  });

  it('drops a question with an unclosed code block and keeps the others', () => {
    const result = parse([
      'lang: en',
      '## Good',
      'A',
      '## Broken',
      '```',
      'code never closed',
    ]);
    expect(result.items.map((item) => item.prompt)).toEqual(['Good']);
    expect(result.errors).toEqual([{ line: 5, code: 'unclosed_code_block' }]);
  });

  it('keeps a fence inside an explanation', () => {
    const result = parse([
      'lang: en',
      '## Q',
      'A',
      'Explanation: See:',
      '```',
      '## x',
      '```',
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items[0]?.explanation).toBe('See:\n```\n## x\n```');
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

  it('reports both an empty prompt and an empty answer', () => {
    const result = parse(['lang: en', '##  ']);
    expect(result.errors).toEqual([
      { line: 2, code: 'empty_prompt' },
      { line: 2, code: 'empty_answer' },
    ]);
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

  it('accepts a field exactly at the length limit', () => {
    const result = parse(['lang: en', '## 12345', '12345'], 5);
    expect(result.errors).toEqual([]);
    expect(result.items).toHaveLength(1);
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

  it('stops collecting errors after the limit', () => {
    const lines = ['lang: en'];
    for (let i = 0; i < maxParseErrors + 50; i += 1) lines.push(`stray ${i}`);
    const result = parse(lines);
    expect(result.errors).toHaveLength(maxParseErrors);
    expect(result.errors[0]).toEqual({
      line: 2,
      code: 'text_outside_question',
    });
  });
});

describe('parseCollectionText: size', () => {
  it('parses thousands of questions and very long lines', () => {
    const lines = ['lang: en'];
    for (let i = 0; i < 5000; i += 1)
      lines.push(`## Question ${i}`, `Answer ${i}`);
    const result = parse(lines);
    expect(result.items).toHaveLength(5000);
    expect(result.errors).toEqual([]);

    const long = parse(['lang: en', '## Q', 'a'.repeat(100_000)], 200_000);
    expect(long.items[0]?.answer).toHaveLength(100_000);

    const spaces = parse(
      ['lang: en', '## Q', ' '.repeat(100_000) + 'x'],
      200_000,
    );
    expect(spaces.items).toHaveLength(1);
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

  it('keeps bold text in the answer', () => {
    expect(parse(['lang: en', '## Q', '**2 ** 3**']).items[0]?.answer).toBe(
      '**2 ** 3**',
    );
  });
});

describe('formatCollectionText', () => {
  const reparse = (items: CollectionTextItem[]) =>
    parseCollectionText(formatCollectionText('en', items), {
      maxFieldLength: MAX,
    });

  it('writes the language line and one block per item', () => {
    expect(
      formatCollectionText('uk', [
        {
          prompt: 'Що таке замикання?',
          answer: 'Функція.',
          explanation: 'Так.',
        },
        { prompt: 'Q2', answer: 'A2' },
      ]),
    ).toBe(
      [
        'lang: uk',
        '',
        '## Що таке замикання?',
        'Функція.',
        'Explanation:',
        'Так.',
        '',
        '## Q2',
        'A2',
      ].join('\n'),
    );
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

  it('puts a multi-line prompt on one line', () => {
    expect(
      reparse([{ prompt: ' What is\n  a closure? ', answer: 'A' }]).items[0]
        ?.prompt,
    ).toBe('What is a closure?');
  });

  it('does not let answer or explanation lines start a question or an explanation', () => {
    const result = reparse([
      {
        prompt: 'Q',
        answer: 'First\n## Heading\nexplanation: not yet',
        explanation: 'Why\n## Heading\nExplanation: again',
      },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items).toEqual([
      {
        line: 3,
        prompt: 'Q',
        answer: 'First\n ## Heading\n explanation: not yet',
        explanation: 'Why\n ## Heading\nExplanation: again',
      },
    ]);
  });

  it('leaves out an empty explanation', () => {
    expect(
      formatCollectionText('en', [
        { prompt: 'Q', answer: 'A', explanation: '  ' },
      ]),
    ).toBe('lang: en\n\n## Q\nA');
  });

  it('lets the parser report a missing answer', () => {
    expect(reparse([{ prompt: 'Q', answer: '' }]).errors).toEqual([
      { line: 3, code: 'empty_answer' },
    ]);
  });

  it('writes only the language line when there are no items', () => {
    expect(formatCollectionText('en', [])).toBe('lang: en');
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
