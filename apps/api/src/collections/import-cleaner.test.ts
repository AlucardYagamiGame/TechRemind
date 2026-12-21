import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collectionFieldMaxLength } from '../config/collection-limits.ts';
import { parseCollectionText } from '../domain/collection-text.ts';
import type { Gemini } from './gemini.ts';
import { createImportCleaner } from './import-cleaner.ts';

const source = `Here are your questions:
1. **Q:** What is hoisting?
**Answer:** Declarations move to the top of their scope.
Explanation: Only declarations move, not values.
2. Q: What is a closure?
A: A function together with its lexical scope.`;

function fakeGemini(answer: () => Promise<unknown>) {
  const calls: { system: string; user: string; schema: object }[] = [];
  const gemini: Gemini = {
    generateJson(system, user, schema) {
      calls.push({ system, user, schema });
      return answer();
    },
  };
  return { calls, gemini };
}

const clean = (answer: unknown) =>
  createImportCleaner({
    gemini: fakeGemini(() => Promise.resolve(answer)).gemini,
  }).clean(source);

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  logged.mockRestore();
});

describe('createImportCleaner', () => {
  it('writes the items as import text that parses without errors', async () => {
    const result = await clean({
      language: 'en',
      items: [
        {
          prompt: 'What is hoisting?',
          answer: 'Declarations move to the top of their scope.',
          explanation: 'Only declarations move, not values.',
        },
        {
          prompt: 'What is a closure?',
          answer: 'A function together with its lexical scope.',
        },
      ],
    });

    expect(result).toEqual({
      content: [
        'lang: en',
        '',
        '## What is hoisting?',
        'Declarations move to the top of their scope.',
        'Explanation:',
        'Only declarations move, not values.',
        '',
        '## What is a closure?',
        'A function together with its lexical scope.',
      ].join('\n'),
      itemCount: 2,
      droppedCount: 0,
    });
    expect(
      parseCollectionText(result.content, {
        maxFieldLength: collectionFieldMaxLength,
      }).errors,
    ).toEqual([]);
  });

  it('leaves out and counts items whose words are not in the pasted text', async () => {
    const result = await clean({
      language: 'en',
      items: [
        {
          prompt: 'What is a closure?',
          answer: 'A function together with its lexical scope.',
        },
        {
          prompt: 'Що таке підняття?',
          answer: 'Оголошення переносяться на початок області видимості.',
        },
        {
          prompt: 'What is hoisting?',
          answer: 'Variables are created before any code runs at all.',
        },
      ],
    });

    expect(result.itemCount).toBe(1);
    expect(result.droppedCount).toBe(2);
    expect(result.content).toContain('## What is a closure?');
    expect(result.content).not.toContain('hoisting');
  });
});
