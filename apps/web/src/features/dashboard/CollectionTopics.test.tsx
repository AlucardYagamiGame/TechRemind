import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const javascript = {
  slug: 'javascript',
  name: { uk: 'JavaScript (основи)', en: 'JavaScript Core' },
  description: { uk: '', en: '' },
  quizEnabled: true,
  questionCount: 2,
  reviewedCount: 0,
  readinessPercent: 0,
};

const collection = (
  id: string,
  title: string,
  questionCount: number,
  en = questionCount,
  readinessPercent = 0,
) => ({
  id,
  title,
  questionCount,
  translated: { uk: questionCount, en },
  reviewedCount: readinessPercent > 0 ? 2 : 0,
  readinessPercent,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});

const collections = [
  collection('c-1', 'JS notes', 3, 1, 33),
  collection('c-2', 'SQL', 2),
  collection('c-3', 'Empty', 0),
];

const privateQuestion = {
  id: 'p-1',
  slug: null,
  topicSlug: null,
  collectionId: 'c-1',
  mode: 'self_check',
  prompt: { uk: '', en: 'What is hoisting?' },
  answer: { uk: '', en: 'Declarations move up.' },
  explanation: null,
  status: 'new',
};

function stubBackend({
  role = 'admin',
  collectionsStatus = 200,
}: { role?: string; collectionsStatus?: number } = {}) {
  const fetchMock = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >((path) => {
    if (path === '/api/auth/me')
      return Promise.resolve(
        json(200, { user: { email: 'a@example.com', role } }),
      );
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [javascript] }));
    if (path === '/api/collections')
      return Promise.resolve(
        collectionsStatus === 200
          ? json(200, { collections })
          : json(collectionsStatus, { error: { code: 'internal_error' } }),
      );
    if (path === '/api/sessions/shortcuts')
      return Promise.resolve(
        json(200, { unknownCount: 0, forReviewCount: 0, hasProgress: false }),
      );
    if (path === '/api/sessions')
      return Promise.resolve(json(200, { questions: [privateQuestion] }));
    return Promise.resolve(json(200, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );

const card = async (name: string) =>
  (await screen.findByRole('checkbox', { name })).closest('li') as HTMLElement;

const setup = () =>
  within(screen.getByRole('complementary', { name: 'Start a session' }));

const requested = (fetchMock: ReturnType<typeof stubBackend>, path: string) =>
  fetchMock.mock.calls.filter(([called]) => called === path);

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Collections on the Dashboard', () => {
  it('shows an Admin their Collections next to the Topics', async () => {
    stubBackend();
    renderDashboard();

    expect(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
    const notes = await card('JS notes');

    expect(notes).toHaveTextContent('Questions: 3');
    expect(
      within(notes).getByRole('img', { name: 'Readiness 33%' }),
    ).toBeInTheDocument();
    expect(notes).not.toHaveTextContent('My topic');
    expect(notes).not.toHaveTextContent('Quiz');
    expect(notes).toHaveTextContent('UK 3 · EN 1');
    expect(await card('SQL')).not.toHaveTextContent('UK 2');
    expect(
      screen.getByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
  });

  it('shows all Topics with no button on and filters with My and Public', async () => {
    stubBackend();
    renderDashboard();
    await screen.findByRole('checkbox', { name: 'JavaScript Core' });
    await screen.findByRole('checkbox', { name: 'JS notes' });

    fireEvent.click(screen.getByRole('button', { name: 'My' }));
    expect(
      screen.queryByRole('checkbox', { name: 'JavaScript Core' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'JS notes' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Public' }));
    expect(
      screen.getByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'JS notes' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'My' }));
    expect(
      screen.queryByRole('checkbox', { name: 'JS notes' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Public' }));
    expect(screen.getByRole('checkbox', { name: 'JS notes' })).toBeVisible();
  });

  it('leaves out a Collection without Questions', async () => {
    stubBackend();
    renderDashboard();
    await card('JS notes');
    expect(
      screen.queryByRole('checkbox', { name: 'Empty' }),
    ).not.toBeInTheDocument();
  });

  it('still shows the Topics when the Collections cannot be loaded', async () => {
    stubBackend({ collectionsStatus: 500 });
    renderDashboard();

    expect(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'JS notes' }),
    ).not.toBeInTheDocument();
  });

  it('unselects and disables a Collection in Quiz mode', async () => {
    stubBackend();
    renderDashboard();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'JS notes' }));
    expect(screen.getByRole('checkbox', { name: 'JS notes' })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));

    const notes = screen.getByRole('checkbox', { name: 'JS notes' });
    expect(notes).not.toBeChecked();
    expect(notes).toBeDisabled();
  });

  it('sums the Questions of Topics and Collections for the Session', async () => {
    stubBackend();
    renderDashboard();

    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );
    fireEvent.click(await screen.findByRole('checkbox', { name: 'JS notes' }));

    expect(setup().getByRole('slider')).toHaveAttribute('max', '5');
  });

  it('starts a Session with the Topic slugs and the Collection ids apart', async () => {
    const fetchMock = stubBackend();
    renderDashboard();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );
    fireEvent.click(await screen.findByRole('checkbox', { name: 'JS notes' }));

    fireEvent.click(setup().getByRole('button', { name: 'Start session' }));

    expect(await screen.findByText('Question 1 of 1')).toBeInTheDocument();
    const [, init] = requested(fetchMock, '/api/sessions')[0] ?? [];
    expect(JSON.parse(init?.body as string)).toEqual({
      mode: 'self_check',
      topicSlugs: ['javascript'],
      collectionIds: ['c-1'],
      count: 2,
    });
  });

  it('starts a Session from a Collection alone and names it in the heading', async () => {
    const fetchMock = stubBackend();
    renderDashboard();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'JS notes' }));

    fireEvent.click(setup().getByRole('button', { name: 'Start session' }));

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'What is hoisting?',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('JS notes')).toBeInTheDocument();
    const [, init] = requested(fetchMock, '/api/sessions')[0] ?? [];
    expect(JSON.parse(init?.body as string)).toEqual({
      mode: 'self_check',
      topicSlugs: [],
      collectionIds: ['c-1'],
      count: 3,
    });
  });
});
