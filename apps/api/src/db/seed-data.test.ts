import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseSeed, planRetirement } from './seed-data.ts';

function validSeed() {
  return {
    topics: [
      {
        slug: 'js',
        name: { uk: 'JS', en: 'JS' },
        description: { uk: 'опис', en: 'desc' },
        quizEnabled: true,
      },
      {
        slug: 'http',
        name: { uk: 'HTTP', en: 'HTTP' },
        description: { uk: '', en: '' },
        quizEnabled: false,
      },
    ],
    questions: [
      {
        slug: 'q1',
        topicSlug: 'js',
        prompt: { uk: 'п', en: 'p' },
        answer: { uk: 'в', en: 'a' },
        quizOptions: [
          { uk: 'так', en: 'yes', isCorrect: true },
          { uk: 'ні', en: 'no', isCorrect: false },
        ],
        explanation: { uk: '', en: '' },
      },
      {
        slug: 'q2',
        topicSlug: 'http',
        prompt: { uk: 'п', en: 'p' },
        answer: { uk: 'в', en: 'a' },
        quizOptions: [],
        explanation: { uk: 'пояснення', en: 'explanation' },
      },
    ],
    sampleUsers: [
      {
        role: 'user',
        progress: [
          {
            topicSlug: 'js',
            questionSlug: 'q1',
            status: 'known',
            statusUpdatedDaysAgo: 2,
          },
        ],
      },
    ],
  };
}

describe('parseSeed', () => {
  it('accepts the real data/seed.json', () => {
    const file = fileURLToPath(
      new URL('../../../../data/seed.json', import.meta.url),
    );
    const seed = parseSeed(JSON.parse(readFileSync(file, 'utf8')));
    expect(seed.topics.length).toBeGreaterThan(0);
    expect(seed.questions.length).toBeGreaterThan(0);
  });

  it('requires at least 2 options and exactly one correct for quiz-enabled topics', () => {
    const fewOptions = validSeed();
    fewOptions.questions[0].quizOptions = [
      { uk: 'так', en: 'yes', isCorrect: true },
    ];
    expect(() => parseSeed(fewOptions)).toThrow(/at least 2 quiz options/);

    const twoCorrect = validSeed();
    twoCorrect.questions[0].quizOptions[1].isCorrect = true;
    expect(() => parseSeed(twoCorrect)).toThrow(/exactly one correct/);

    const noCorrect = validSeed();
    noCorrect.questions[0].quizOptions[0].isCorrect = false;
    expect(() => parseSeed(noCorrect)).toThrow(/exactly one correct/);
  });
});

describe('planRetirement', () => {
  it('retires rows missing from the seed that are not retired yet', () => {
    const plan = planRetirement(
      [
        { slug: 'a', retiredAt: null },
        { slug: 'b', retiredAt: null },
      ],
      ['a'],
    );
    expect(plan).toEqual({ retire: ['b'], unretire: [] });
  });
});
