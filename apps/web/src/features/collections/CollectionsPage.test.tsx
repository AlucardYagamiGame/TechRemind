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

  it('translates a topic and reports the duplicates found after it', async () => {
    const fetchMock = renderCollections({
      write: () =>
        json(200, {
          translated: 3,
          skipped: 0,
          duplicates: [{ prompt: 'Що таке замикання?', language: 'uk' }],
        }),
    });

    fireEvent.click((await screen.findAllByText('Generate translations'))[0]!);

    expect(
      await screen.findByText('Translated: 3. Skipped: 0.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'After translation, 1 questions have the same text as another question: “Що таке замикання?”',
      ),
    ).toBeInTheDocument();
    expect(calls(fetchMock, 'POST')[0]![0]).toBe(
      '/api/collections/c-1/translate',
    );
  });

  it('hides Generate translations for a topic without questions', async () => {
    renderCollections({ list: [collection('c-1', 'Empty', 0)] });

    expect(await screen.findByText('Empty')).toBeInTheDocument();
    expect(screen.queryByText('Generate translations')).not.toBeInTheDocument();
  });

  it.each([
    ['a User', 'user' as const],
    ['a Guest', null],
  ])('sends %s away without asking for Collections', async (_name, role) => {
    const fetchMock = renderCollections({ role });

    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).not.toHaveTextContent('My topics');
    expect(calls(fetchMock, 'GET')).toHaveLength(0);
  });

  it('shows the empty state', async () => {
    renderCollections({ list: [] });
    expect(await screen.findByText('No topics yet')).toBeInTheDocument();
  });

  it('shows an error and loads again on retry', async () => {
    const fetchMock = renderCollections({ listStatus: 500 });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(calls(fetchMock, 'GET')).toHaveLength(2);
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

  it('does not allow an empty name', async () => {
    renderCollections();
    await screen.findByText('JS notes');
    type('   ');
    expect(
      screen.getByRole('button', { name: 'Create my topic' }),
    ).toBeDisabled();
  });

  it.each([
    ['title_taken', 'You already have a topic with this name.'],
    ['limit_reached', 'You have reached the limit.'],
  ])('explains %s', async (code, text) => {
    renderCollections({
      write: () => json(409, { error: { code, message: 'x' } }),
    });
    await screen.findByText('JS notes');

    type('JS notes');
    fireEvent.click(screen.getByRole('button', { name: 'Create my topic' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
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

  it('keeps the form open and explains a taken name', async () => {
    renderCollections({
      write: () => json(409, { error: { code: 'title_taken', message: 'x' } }),
    });
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('New name for JS notes'), {
      target: { value: 'SQL' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already have');
    expect(screen.getByLabelText('New name for JS notes')).toBeInTheDocument();
  });

  it('closes the form on cancel without a request', async () => {
    const fetchMock = renderCollections();
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Rename' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('JS notes')).toBeInTheDocument();
    expect(calls(fetchMock, 'PUT')).toHaveLength(0);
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

  it('keeps the Collection on cancel', async () => {
    const fetchMock = renderCollections();
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('JS notes')).toBeInTheDocument();
    expect(calls(fetchMock, 'DELETE')).toHaveLength(0);
  });

  it('shows an error and keeps the Collection when deleting fails', async () => {
    renderCollections({
      write: () =>
        json(500, { error: { code: 'internal_error', message: 'x' } }),
    });
    const row = (await screen.findByText('JS notes')).closest(
      'li',
    ) as HTMLElement;

    fireEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong',
    );
    expect(screen.getByText('JS notes')).toBeInTheDocument();
  });
});
