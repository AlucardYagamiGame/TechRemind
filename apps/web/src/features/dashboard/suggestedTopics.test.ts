import { describe, expect, it } from 'vitest';
import { suggestedTopics } from './suggestedTopics.ts';

const topic = (
  slug: string,
  readinessPercent?: number,
  uk = slug,
  en = slug,
) => ({
  slug,
  name: { uk, en },
  description: { uk: '', en: '' },
  quizEnabled: true,
  questionCount: 10,
  readinessPercent,
});

const slugs = (...args: Parameters<typeof suggestedTopics>) =>
  suggestedTopics(...args).map((item) => item.slug);

describe('suggestedTopics', () => {
  it('takes the three Topics with the lowest Readiness, including 0%', () => {
    const topics = [
      topic('a', 80),
      topic('b', 0),
      topic('c', 40),
      topic('d', 20),
    ];

    expect(slugs(topics, 'en')).toEqual(['b', 'd', 'c']);
    expect(topics.map((item) => item.slug)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('orders equal Readiness by the Topic name of the interface language, ignoring case', () => {
    const topics = [
      topic('first', 0, 'Яблуко', 'banana'),
      topic('second', 0, 'Абетка', 'Cherry'),
      topic('third', 0, 'Мова', 'Apple'),
    ];

    expect(slugs(topics, 'en')).toEqual(['third', 'first', 'second']);
    expect(slugs(topics, 'uk')).toEqual(['second', 'third', 'first']);
  });

  it('follows the Ukrainian alphabet for і, ї and є', () => {
    const topics = [
      topic('zh', 0, 'Ж'),
      topic('yi', 0, 'Ї'),
      topic('ye', 0, 'Є'),
      topic('i', 0, 'І'),
    ];

    expect(slugs(topics, 'uk')).toEqual(['ye', 'zh', 'i']);
  });

  it('suggests only what there is and nothing without Readiness', () => {
    expect(slugs([topic('a', 10)], 'en')).toEqual(['a']);
    expect(slugs([topic('a'), topic('b')], 'en')).toEqual([]);
  });
});
