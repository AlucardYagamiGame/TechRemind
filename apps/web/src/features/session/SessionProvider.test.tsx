import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSession, type SessionStore } from './SessionContext.ts';
import { SessionProvider } from './SessionProvider.tsx';

const start = { mode: 'quiz' as const, topics: [], questions: [] };

function renderStore(viewer: string | null) {
  const store: { current: SessionStore | null } = { current: null };
  function Probe() {
    const value = useSession();
    store.current = value;
    return <p>{value.session ? value.session.mode : 'none'}</p>;
  }
  const tree = (who: string | null) => (
    <SessionProvider viewer={who}>
      <Probe />
    </SessionProvider>
  );
  const view = render(tree(viewer));
  return {
    text: () => view.container.textContent,
    get: () => store.current as SessionStore,
    as: (who: string | null) => view.rerender(tree(who)),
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
});
