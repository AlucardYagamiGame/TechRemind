import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const collection = (id: string, title: string, questionCount = 3) => ({
  id,
  title,
  questionCount,
  translated: { uk: questionCount, en: 1 },
  updatedAt: '2026-12-02T10:00:00.000Z',
});

function renderCollections({
  role = 'admin',
  list = [collection('c-1', 'JS notes'), collection('c-2', 'SQL')],
  listStatus = 200,
}: {
  role?: 'admin' | 'user' | null;
  list?: unknown[];
  listStatus?: number;
} = {}) {
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path === '/api/auth/me')
      return Promise.resolve(
        role
          ? json(200, { user: { email: 'a@example.com', role } })
          : json(401, { error: { code: 'unauthorized', message: 'x' } }),
      );
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [] }));
    const method = init?.method ?? 'GET';
    if (path === '/api/collections' && method === 'GET')
      return Promise.resolve(
        listStatus === 200
          ? json(200, { collections: list })
          : json(listStatus, { error: { code: 'internal_error' } }),
      );
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/collections']}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}

const calls = (fetchMock: ReturnType<typeof vi.fn>, method: string) =>
  fetchMock.mock.calls.filter(
    ([path, init]) =>
      String(path).startsWith('/api/collections') &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  );

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Collections page', () => {
  it('shows an Admin the Collections with their counts and the menu item', async () => {
    renderCollections();

    const first = (await screen.findByText('JS notes')).closest('li');
    expect(first).toHaveTextContent('Questions: 3');
    expect(first).toHaveTextContent('UK: 3 · EN: 1');
    expect(screen.getByText('SQL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(
      screen.getByRole('link', { name: 'My collections' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it.each([
    ['a User', 'user' as const],
    ['a Guest', null],
  ])('sends %s away without asking for Collections', async (_name, role) => {
    const fetchMock = renderCollections({ role });

    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).not.toHaveTextContent('My collections');
    expect(calls(fetchMock, 'GET')).toHaveLength(0);
  });

  it('shows the empty state', async () => {
    renderCollections({ list: [] });
    expect(await screen.findByText('No collections yet')).toBeInTheDocument();
  });

  it('shows an error and loads again on retry', async () => {
    const fetchMock = renderCollections({ listStatus: 500 });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(calls(fetchMock, 'GET')).toHaveLength(2);
  });
});
