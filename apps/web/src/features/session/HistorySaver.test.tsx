import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HistorySaver } from './HistorySaver.tsx';
import { useSession } from './SessionContext.ts';
import { SessionProvider } from './SessionProvider.tsx';

function finishSession(viewer: string | null, slugs: string[] = ['react']) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(null, { status: 201 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(useSession, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SessionProvider viewer={viewer}>
        <HistorySaver />
        {children}
      </SessionProvider>
    ),
  });
  act(() =>
    result.current.start({
      mode: 'quiz',
      topics: slugs.map((slug) => ({
        slug,
        name: { uk: slug, en: slug },
      })),
      questions: [],
    }),
  );
  act(() => result.current.answer('known'));
  act(() => result.current.finish());
  return fetchMock;
}

describe('HistorySaver', () => {
  it('saves a finished Session of a User once', () => {
    const fetchMock = finishSession('a@example.com');

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/training-sessions',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mode: 'quiz',
          topicSlugs: ['react'],
          knownCount: 1,
          unknownCount: 0,
          forReviewCount: 0,
          skippedCount: 0,
        }),
      }),
    );
  });

  it('saves nothing for a Guest', () => {
    expect(finishSession(null)).not.toHaveBeenCalled();
  });

  it('leaves Collections out of the saved Topics', () => {
    const fetchMock = finishSession('a@example.com', [
      'react',
      'collection:c-1',
    ]);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/training-sessions',
      expect.objectContaining({
        body: expect.stringContaining('"topicSlugs":["react"]'),
      }),
    );
  });

  it('saves nothing for a Session made only of Collections', () => {
    expect(
      finishSession('a@example.com', ['collection:c-1']),
    ).not.toHaveBeenCalled();
  });
});
