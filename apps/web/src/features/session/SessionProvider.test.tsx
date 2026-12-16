import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
  it('keeps the started Session', () => {
    const store = renderStore(null);

    act(() => store.get().start(start));

    expect(store.text()).toBe('quiz');
  });

  it.each([
    ['a User logs out', 'a@b.co', null],
    ['a Guest logs in', null, 'a@b.co'],
    ['another User logs in', 'a@b.co', 'c@d.co'],
  ])('hides the Session when %s', (_name, before, after) => {
    const store = renderStore(before);
    act(() => store.get().start(start));

    store.as(after);

    expect(store.text()).toBe('none');
  });

  it('saves a running Session in sessionStorage', () => {
    const store = renderStore(null);

    act(() => store.get().start(start));
    act(() => store.get().answer('known'));

    expect(saved()).toMatchObject({ mode: 'quiz', pendingAnswer: 'known' });
  });

  it('restores a running Session after a reload', () => {
    seed({ outcomes: ['known'] });

    const store = renderStore(null);

    expect(store.text()).toBe('quiz');
    expect(store.get().session?.outcomes).toEqual(['known']);
  });

  it('restores the Session of a User once the account is known', () => {
    seed({ viewer: 'a@b.co' });

    const store = renderStore(null, true);
    expect(store.text()).toBe('none');
    expect(saved()).not.toBeNull();

    store.as('a@b.co');

    expect(store.text()).toBe('quiz');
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

  it('removes the stored Session when it finishes', () => {
    const store = renderStore(null);
    act(() => store.get().start(start));

    act(() => store.get().finish());

    expect(saved()).toBeNull();
  });

  it.each([
    ['broken JSON', '{'],
    ['not an object', '5'],
    ['a finished Session', JSON.stringify({ finished: true })],
    ['an unknown mode', JSON.stringify({ mode: 'other' })],
  ])('ignores %s in sessionStorage', (_name, raw) => {
    window.sessionStorage.setItem(storageKey, raw);

    const store = renderStore(null);

    expect(store.text()).toBe('none');
  });

  it('ignores a stored finished Session with valid fields', () => {
    seed({ finished: true, outcomes: ['known', 'known'] });

    expect(renderStore(null).text()).toBe('none');
  });

  it('works when sessionStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const store = renderStore(null);

    act(() => store.get().start(start));

    expect(store.text()).toBe('quiz');
  });
});
