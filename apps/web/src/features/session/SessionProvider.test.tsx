import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSession, type SessionStore } from './SessionContext.ts';
import { SessionProvider } from './SessionProvider.tsx';
import type { SessionStart } from './sessionReducer.ts';

const question = {
  id: 'q1',
  topicSlug: 'git',
  prompt: { uk: 'a', en: 'a' },
} as unknown as SessionStart['questions'][number];
const start: SessionStart = {
  mode: 'quiz',
  topics: [{ slug: 'git', name: { uk: 'Git', en: 'Git' } }],
  questions: [question, { ...question, id: 'q2' }],
};
const storageKey = 'techremind.session';

function saved() {
  const raw = window.sessionStorage.getItem(storageKey);
  return raw === null ? null : JSON.parse(raw);
}

function seed(overrides: Record<string, unknown> = {}) {
  window.sessionStorage.setItem(
    storageKey,
    JSON.stringify({
      ...start,
      viewer: null,
      outcomes: [],
      pendingAnswer: null,
      finished: false,
      ...overrides,
    }),
  );
}

function renderStore(viewer: string | null, checking = false) {
  const store: { current: SessionStore | null } = { current: null };
  function Probe() {
    const value = useSession();
    store.current = value;
    return <p>{value.session ? value.session.mode : 'none'}</p>;
  }
  const tree = (who: string | null, isChecking = checking) => (
    <SessionProvider viewer={who} checking={isChecking}>
      <Probe />
    </SessionProvider>
  );
  const view = render(tree(viewer));
  return {
    text: () => view.container.textContent,
    get: () => store.current as SessionStore,
    as: (who: string | null, isChecking = false) =>
      view.rerender(tree(who, isChecking)),
  };
}

describe('SessionProvider', () => {
  it('restores a running Session after a reload', () => {
    seed({ outcomes: ['known'] });

    const store = renderStore(null);

    expect(store.text()).toBe('quiz');
    expect(store.get().session?.outcomes).toEqual(['known']);
  });

  it('removes the stored Session of another viewer', () => {
    seed({ viewer: 'a@b.co' });

    const store = renderStore(null, true);
    store.as('c@d.co');

    expect(store.text()).toBe('none');
    expect(saved()).toBeNull();
  });

  it('removes the stored Session when the User logs out', () => {
    const store = renderStore('a@b.co');
    act(() => store.get().start(start));

    store.as(null);

    expect(saved()).toBeNull();
  });
});
