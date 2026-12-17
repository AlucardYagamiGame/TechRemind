import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const empty = { uk: '', en: '' };

const both = {
  id: 'q-1',
  prompt: { uk: 'Що таке замикання?', en: 'What is a closure?' },
  answer: { uk: 'Функція зі своєю областю.', en: 'A function with its scope.' },
  explanation: { uk: 'Область видимості', en: 'Scope' },
};

const englishOnly = {
  id: 'q-2',
  prompt: { uk: '', en: 'What is a promise?' },
  answer: { uk: '', en: 'A future value.' },
  explanation: empty,
};

const saved = {
  id: 'c-1',
  title: 'JS notes',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

function renderEditor({
  role = 'admin',
  language = 'en',
  collectionStatus = 200,
  questionsStatus = 200,
  questions = [both, englishOnly],
}: {
  role?: 'admin' | 'user' | null;
  language?: 'en' | 'uk';
  collectionStatus?: number;
  questionsStatus?: number;
  questions?: unknown[];
} = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language]);
  const fetchMock = vi.fn((path: string) => {
    if (path === '/api/auth/me')
      return Promise.resolve(
        role
          ? json(200, { user: { email: 'a@example.com', role } })
          : json(401, { error: { code: 'unauthorized', message: 'x' } }),
      );
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [] }));
    if (path === '/api/collections/c-1')
      return Promise.resolve(
        collectionStatus === 200
          ? json(200, { collection: saved })
          : json(collectionStatus, {
              error: { code: 'not_found', message: 'x' },
            }),
      );
    if (path === '/api/collections/c-1/questions')
      return Promise.resolve(
        questionsStatus === 200
          ? json(200, { questions })
          : json(questionsStatus, { error: { code: 'internal_error' } }),
      );
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/collections/c-1']}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}

const asked = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls
    .map(([path]) => String(path))
    .filter((path) => path.startsWith('/api/collections'));

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
});

describe('Collection editor', () => {
  it('shows the title, the count and the Questions in the interface language', async () => {
    renderEditor();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'JS notes' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Questions: 2')).toBeInTheDocument();
    expect(screen.getByText('What is a closure?')).toBeInTheDocument();
    expect(screen.getByText('A function with its scope.')).toBeInTheDocument();
    expect(screen.getByText('Scope')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '← My collections' }),
    ).toHaveAttribute('href', '/collections');
  });

  it('shows the Ukrainian text when the interface is Ukrainian', async () => {
    renderEditor({ language: 'uk' });
    expect(await screen.findByText('Що таке замикання?')).toBeInTheDocument();
    expect(screen.getByText('Функція зі своєю областю.')).toBeInTheDocument();
  });

  it('falls back to the other language and says so', async () => {
    renderEditor({ language: 'uk' });

    const fallback = (await screen.findByText('What is a promise?')).closest(
      'li',
    );

    expect(fallback).toHaveTextContent('A future value.');
    expect(fallback).toHaveTextContent('Лише мовою: English');
    expect(
      screen.getByText('Що таке замикання?').closest('li'),
    ).not.toHaveTextContent('Лише мовою');
  });

  it('shows no explanation line when there is none', async () => {
    renderEditor({ questions: [englishOnly] });
    const item = (await screen.findByText('What is a promise?')).closest('li');
    expect(item).not.toHaveTextContent('Explanation');
  });

  it('shows the empty state', async () => {
    renderEditor({ questions: [] });
    expect(await screen.findByText('No questions yet')).toBeInTheDocument();
    expect(screen.getByText('Questions: 0')).toBeInTheDocument();
  });

  it('says the Collection was not found and shows no Questions', async () => {
    renderEditor({ collectionStatus: 404, questionsStatus: 404 });
    expect(
      await screen.findByText('This collection was not found.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('shows an error and loads both again on retry', async () => {
    const fetchMock = renderEditor({ questionsStatus: 500 });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(asked(fetchMock)).toHaveLength(4);
  });

  it.each([
    ['a User', 'user' as const],
    ['a Guest', null],
  ])('sends %s away without asking for the Collection', async (_name, role) => {
    const fetchMock = renderEditor({ role });

    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).not.toHaveTextContent('JS notes');
    expect(asked(fetchMock)).toHaveLength(0);
  });
});
