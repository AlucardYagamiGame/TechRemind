import { fireEvent, render, screen, within } from '@testing-library/react';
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
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});

const saved = (id: string, title: string) => ({
  id,
  title,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
});

type Handler = (method: string, body: unknown) => Response;

function renderCollections({
  role = 'admin',
  list = [collection('c-1', 'JS notes'), collection('c-2', 'SQL')],
  listStatus = 200,
  write = () => json(200, {}),
}: {
  role?: 'admin' | 'user' | null;
  list?: unknown[];
  listStatus?: number;
  write?: Handler;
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
    if (path.endsWith('/questions') && method === 'GET')
      return Promise.resolve(json(200, { questions: [] }));
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    return Promise.resolve(write(method, body));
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
    expect(first).toHaveTextContent('Generate translations');
    expect(screen.getByText('SQL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(screen.getByRole('link', { name: 'My topics' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('creating a Collection', () => {
  const type = (value: string) =>
    fireEvent.change(screen.getByLabelText('Topic name'), {
      target: { value },
    });

  it('creates it and opens its editor', async () => {
    const fetchMock = renderCollections({
      write: () => json(201, { collection: saved('c-3', 'React') }),
    });
    await screen.findByText('JS notes');

    type('  React ');
    fireEvent.click(screen.getByRole('button', { name: 'Create my topic' }));

    expect(
      await screen.findByRole('link', { name: '← My topics' }),
    ).toBeInTheDocument();
    expect(calls(fetchMock, 'POST')[0]?.[1]).toMatchObject({
      body: JSON.stringify({ title: 'React' }),
    });
  });
});

describe('renaming a Collection', () => {
  it('saves the new name', async () => {
    const fetchMock = renderCollections({
      write: () => json(200, { collection: saved('c-1', 'JavaScript') }),
    });
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('New name for JS notes'), {
      target: { value: ' JavaScript ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() =>
      expect(
        screen.queryByLabelText('New name for JS notes'),
      ).not.toBeInTheDocument(),
    );
    const list = screen.getByRole('list');
    expect(within(list).getByText('JavaScript')).toBeInTheDocument();
    expect(within(list).queryByText('JS notes')).not.toBeInTheDocument();
    expect(calls(fetchMock, 'PUT')[0]).toEqual([
      '/api/collections/c-1',
      expect.objectContaining({
        body: JSON.stringify({ title: 'JavaScript' }),
      }),
    ]);
  });
});

describe('deleting a Collection', () => {
  it('asks first, then removes it', async () => {
    const fetchMock = renderCollections({
      write: () => new Response(null, { status: 204 }),
    });
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    expect(row).toHaveTextContent('Delete this topic and all its questions?');
    expect(calls(fetchMock, 'DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    await vi.waitFor(() =>
      expect(screen.queryByText('JS notes')).not.toBeInTheDocument(),
    );
    expect(calls(fetchMock, 'DELETE')[0]?.[0]).toBe('/api/collections/c-1');
    expect(screen.getByText('SQL')).toBeInTheDocument();
  });
});
