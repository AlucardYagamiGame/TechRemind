import { describe, expect, it } from 'vitest';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import {
  sessionReducer,
  type Session,
  type SessionAction,
  type SessionStart,
} from './sessionReducer.ts';

const question = (id: string): SessionQuestion => ({
  id,
  slug: id,
  topicSlug: 'javascript',
  collectionId: null,
  mode: 'self_check',
  prompt: { uk: id, en: id },
  answer: { uk: id, en: id },
  explanation: null,
  status: 'new',
});

const start: SessionStart = {
  mode: 'self_check',
  topics: [
    { slug: 'javascript', name: { uk: 'JavaScript', en: 'JavaScript' } },
  ],
  questions: [question('one'), question('two'), question('three')],
};

const started: SessionAction = { type: 'start', viewer: null, start };

const run = (...actions: SessionAction[]): Session =>
  actions.reduce(sessionReducer, null) as Session;

describe('sessionReducer', () => {
  it('records the answer when moving on', () => {
    const session = run(
      started,
      { type: 'answer', status: 'known' },
      { type: 'next' },
    );

    expect(session.outcomes).toEqual(['known']);
    expect(session.pendingAnswer).toBeNull();
    expect(session.finished).toBe(false);
  });

  it('records a Question without an answer as Skipped', () => {
    expect(run(started, { type: 'next' }).outcomes).toEqual(['skipped']);
  });

  it('finishes after the last Question', () => {
    const session = run(
      started,
      { type: 'next' },
      { type: 'next' },
      { type: 'next' },
    );

    expect(session.outcomes).toHaveLength(3);
    expect(session.finished).toBe(true);
  });

  it('counts only the shown Questions when finished early', () => {
    const session = run(
      started,
      { type: 'answer', status: 'known' },
      { type: 'next' },
      { type: 'finish' },
    );

    expect(session.outcomes).toEqual(['known', 'skipped']);
    expect(session.finished).toBe(true);
  });
});
