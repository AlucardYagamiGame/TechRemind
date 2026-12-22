import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
};

const question = (id: string) => ({
  id,
  slug: id,
  topicSlug: 'javascript',
  mode: 'self_check',
  prompt: { uk: `Питання ${id}`, en: `Prompt ${id} about \`this\`` },
  answer: { uk: `Відповідь ${id}`, en: `Answer ${id}` },
  explanation: null,
  status: 'new',
});

const queue = () =>
  json(200, { questions: [question('one'), question('two')] });

interface Backend {
  user?: { email: string; role: string };
  save?: () => Promise<Response> | Response;
}

function stubBackend(
  session: () => Promise<Response> | Response = queue,
  { user, save = () => json(200, {}) }: Backend = {},
) {
  const topic = user
    ? { ...javascript, reviewedCount: 0, readinessPercent: 0 }
    : javascript;
  const fetchMock = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >((path) => {
    if (path === '/api/sessions') return Promise.resolve(session());
    if (path.startsWith('/api/progress/')) return Promise.resolve(save());
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [topic] }));
    return Promise.resolve(json(200, { user: user ?? null }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const member = { email: 'a@b.co', role: 'user' };

const savedRequests = (fetchMock: ReturnType<typeof stubBackend>) =>
  fetchMock.mock.calls.filter(([path]) => path.startsWith('/api/progress/'));

const questionHeading = (id: string) =>
  screen.findByRole('heading', { level: 1, name: `Prompt ${id} about this` });

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

async function openSession(asUser = false) {
  renderApp();
  if (asUser) await screen.findByText('Reviewed 0 / 2');
  await selectJavaScript();
  startSession();
  await questionHeading('one');
}

const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const selectJavaScript = async () =>
  fireEvent.click(
    await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
  );

const setup = () =>
  within(screen.getByRole('complementary', { name: 'Start a session' }));

const startSession = () =>
  fireEvent.click(setup().getByRole('button', { name: 'Start session' }));

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('starting a Session', () => {
  it('asks for the queue and opens the Session page', async () => {
    const fetchMock = stubBackend();
    renderApp();
    await selectJavaScript();

    startSession();

    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Self-Check')).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', {
      name: 'Session progress',
    });
    expect(progress).toHaveAttribute('aria-valuenow', '1');
    expect(progress).toHaveAttribute('aria-valuemax', '2');
    const call = fetchMock.mock.calls.find(
      ([path]) => path === '/api/sessions',
    );
    expect(JSON.parse(call?.[1]?.body as string)).toEqual({
      mode: 'self_check',
      topicSlugs: ['javascript'],
      count: 2,
    });
  });
});

describe('Self-Check', () => {
  it('reveals the reference answer and keeps the ratings', async () => {
    stubBackend();
    await openSession();

    click('Show answer');

    const answer = screen.getByRole('region', { name: 'Reference answer' });
    expect(answer).toHaveTextContent('Answer one');
    expect(answer).toHaveFocus();
    const ratings = within(
      screen.getByRole('group', { name: 'Rate your answer' }),
    ).getAllByRole('button');
    expect(ratings.map((button) => button.textContent)).toEqual([
      'Known',
      'For Review',
      'Unknown',
    ]);
    expect(
      screen.queryByRole('button', { name: 'Show answer' }),
    ).not.toBeInTheDocument();
  });

  it('moves a Guest on at once and saves nothing', async () => {
    const fetchMock = stubBackend();
    await openSession();
    click('Show answer');

    click('Known');

    expect(await questionHeading('two')).toHaveFocus();
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    expect(screen.queryByText('Answer two')).not.toBeInTheDocument();
    expect(savedRequests(fetchMock)).toHaveLength(0);
  });

  it('saves the rating of a User and waits for it before moving on', async () => {
    let finishSaving: (response: Response) => void = () => undefined;
    const fetchMock = stubBackend(queue, {
      user: member,
      save: () => new Promise<Response>((resolve) => (finishSaving = resolve)),
    });
    await openSession(true);
    click('Show answer');

    click('For Review');

    expect(screen.getByRole('button', { name: 'Known' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Skip question' }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Saving…' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'For Review' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const [path, init] = savedRequests(fetchMock)[0] ?? [];
    expect(path).toBe('/api/progress/one');
    expect(JSON.parse(init?.body as string)).toEqual({ status: 'for_review' });

    await act(async () => finishSaving(json(200, {})));

    expect(await questionHeading('two')).toBeInTheDocument();
  });

  it('stays and explains when saving fails, then moves on', async () => {
    stubBackend(queue, {
      user: member,
      save: () =>
        json(500, { error: { code: 'internal_error', message: 'x' } }),
    });
    await openSession(true);
    click('Show answer');

    click('Known');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t save your answer.',
    );
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unknown' })).toBeDisabled();

    click('Next question');

    expect(await questionHeading('two')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens the Session Result after the last question', async () => {
    stubBackend();
    await openSession();

    click('Skip question');
    click('Skip question');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Session Result' }),
    ).toBeInTheDocument();
  });
});

describe('Finish on a phone', () => {
  it('stands next to Previous and opens the Session Result', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    stubBackend();
    await openSession();

    const finish = screen.getByRole('button', { name: 'Finish' });
    expect(finish.parentElement).toContainElement(
      screen.getByRole('button', { name: /Previous/ }),
    );
    fireEvent.click(finish);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Session Result' }),
    ).toBeInTheDocument();
  });
});
