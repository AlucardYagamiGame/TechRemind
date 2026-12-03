import { describe, expect, it } from 'vitest';
import {
  buildQueue,
  type QueueCandidate,
  type QuestionStatus,
} from './queue.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const day = 24 * 60 * 60 * 1000;

const question = (
  id: string,
  status: QuestionStatus = 'new',
  daysAgo?: number,
): QueueCandidate => ({
  id,
  status,
  statusUpdatedAt:
    daysAgo === undefined ? null : new Date(now.getTime() - daysAgo * day),
});

const keepOrder = () => 0.999999;
const reorder = () => 0;

const ids = (queue: QueueCandidate[]) => queue.map((item) => item.id);

const mixed = [
  question('A', 'known', 1),
  question('B'),
  question('C', 'unknown', 10),
  question('D', 'for_review', 2),
  question('E'),
];

describe('buildQueue', () => {
  it('puts For Review and Unknown first, then New, then Known', () => {
    expect(ids(buildQueue(mixed, 5, keepOrder))).toEqual([
      'C',
      'D',
      'B',
      'E',
      'A',
    ]);
  });

  it('takes only the requested number from the front of that order', () => {
    expect(ids(buildQueue(mixed, 3, keepOrder))).toEqual(['C', 'D', 'B']);
    expect(ids(buildQueue(mixed, 3, reorder)).slice(0, 2)).toEqual(['C', 'D']);
  });

  it('orders For Review and Unknown together, and Known, by the oldest status date', () => {
    const questions = [
      question('known-new', 'known', 2),
      question('review-old', 'for_review', 20),
      question('known-old', 'known', 9),
      question('unknown-oldest', 'unknown', 40),
      question('review-new', 'for_review', 1),
    ];

    expect(ids(buildQueue(questions, 5, reorder))).toEqual([
      'unknown-oldest',
      'review-old',
      'review-new',
      'known-old',
      'known-new',
    ]);
  });

  it.each<[string, QuestionStatus, number | undefined]>([
    ['New', 'new', undefined],
    ['Known with the same date', 'known', 3],
    ['Unknown with the same date', 'unknown', 3],
  ])('orders %s questions randomly', (_name, status, daysAgo) => {
    const questions = ['1', '2', '3'].map((id) =>
      question(id, status, daysAgo),
    );

    expect(ids(buildQueue(questions, 3, keepOrder))).toEqual(['1', '2', '3']);
    expect(ids(buildQueue(questions, 3, reorder))).toEqual(['2', '3', '1']);
  });

  it('never repeats a question', () => {
    const questions = [question('A'), question('B'), question('A')];

    expect(ids(buildQueue(questions, 3, keepOrder))).toEqual(['A', 'B']);
  });

  it('returns every question when fewer exist than requested, and nothing for no questions', () => {
    expect(buildQueue([question('A')], 10, keepOrder)).toHaveLength(1);
    expect(buildQueue([], 10, keepOrder)).toEqual([]);
  });

  it('keeps the other fields and does not change the given list', () => {
    const questions = [
      { ...question('A'), prompt: 'first' },
      { ...question('B'), prompt: 'second' },
    ];

    const queue = buildQueue(questions, 2, reorder);

    expect(queue.map((item) => item.prompt)).toEqual(['second', 'first']);
    expect(ids(questions)).toEqual(['A', 'B']);
  });
});
