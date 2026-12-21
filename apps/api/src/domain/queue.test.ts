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
  it('mixes For Review, Unknown and New on one level, then Known', () => {
    expect(ids(buildQueue(mixed, 5, keepOrder))).toEqual([
      'B',
      'C',
      'D',
      'E',
      'A',
    ]);
  });

  it('takes only the requested number from the front of that order', () => {
    expect(ids(buildQueue(mixed, 3, keepOrder))).toEqual(['B', 'C', 'D']);
    expect(ids(buildQueue(mixed, 4, reorder))).not.toContain('A');
  });

  it('never repeats a question', () => {
    const questions = [question('A'), question('B'), question('A')];

    expect(ids(buildQueue(questions, 3, keepOrder))).toEqual(['A', 'B']);
  });
});
