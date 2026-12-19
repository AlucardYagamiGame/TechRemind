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

  it('starts a Quiz from the bottom bar', async () => {
    stubBackend();
    renderApp();
    await selectJavaScript();
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Mode' })).getByRole('button', {
        name: 'Quiz',
      }),
    );

    fireEvent.click(
      within(screen.getByRole('region', { name: 'Session' })).getByRole(
        'button',
        { name: /^Start/ },
      ),
    );

    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Quiz')).toBeInTheDocument();
  });

  it('turns the button off while the queue is loading', async () => {
    stubBackend(() => new Promise<Response>(() => undefined));
    renderApp();
    await selectJavaScript();

    startSession();

    expect(setup().getByRole('button', { name: 'Starting…' })).toBeDisabled();
  });

  it('stays on the Dashboard and shows why the Session did not start', async () => {
    stubBackend(() =>
      json(429, { error: { code: 'too_many_requests', message: 'x' } }),
    );
    renderApp();
    await selectJavaScript();

    startSession();

    expect(
      await setup().findByText('Too many requests, please wait a moment.'),
    ).toBeInTheDocument();
    expect(
      setup().getByRole('button', { name: 'Start session' }),
    ).toBeEnabled();
  });

  it('does not pull the User back after they left the Dashboard', async () => {
    let answer: (response: Response) => void = () => undefined;
    stubBackend(() => new Promise<Response>((resolve) => (answer = resolve)));
    renderApp();
    await selectJavaScript();
    startSession();

    fireEvent.click(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Log in' }),
    );
    await act(async () => answer(queue()));

    expect(screen.queryByText('Question 1 of 2')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('Session page', () => {
  it('opens the Session Result on Finish', async () => {
    stubBackend();
    renderApp();
    await selectJavaScript();
    startSession();

    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Session Result' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('progressbar', { name: 'Session progress' }),
    ).not.toBeInTheDocument();
  });

  it('puts Finish below the question on a phone or a tablet', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    stubBackend();
    await openSession();

    expect(screen.getByRole('banner')).not.toHaveTextContent('Question 1 of 2');
    expect(screen.getByRole('main')).toHaveTextContent('Question 1 of 2');
    const finish = screen.getByRole('button', { name: 'Finish' });
    expect(screen.getByRole('main')).toContainElement(finish);
    expect(screen.getByRole('banner')).not.toContainElement(finish);
    fireEvent.click(finish);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Session Result' }),
    ).toBeInTheDocument();
  });

  it('keeps only the mode in the header on a tablet', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 1023.98px)',
    }));
    stubBackend();
    await openSession();

    expect(screen.getByRole('banner')).not.toHaveTextContent('Question 1 of 2');
    expect(screen.getByRole('main')).toHaveTextContent('Question 1 of 2');
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('button', { name: 'Finish' }),
    );
  });

  it('keeps Finish in the header and the question number below it on a desktop', async () => {
    stubBackend();
    await openSession();

    const header = screen.getByRole('banner');
    expect(header).not.toHaveTextContent('Question 1 of 2');
    expect(header).toContainElement(
      screen.getByRole('button', { name: 'Finish' }),
    );
    expect(screen.getByRole('main')).toHaveTextContent('Question 1 of 2');
  });

  it('opens the Dashboard when there is no Session', async () => {
    stubBackend();

    renderApp('/session');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Learned it? Keep it!',
      }),
    ).toBeInTheDocument();
  });
});

describe('Self-Check', () => {
  it('shows the Topic and the question, with code marked, with the ratings but no answer', async () => {
    stubBackend();
    await openSession();

    const heading = await questionHeading('one');
    expect(heading).toHaveFocus();
    expect(within(heading).getByText('this').tagName).toBe('CODE');
    expect(screen.getByText('JavaScript Core')).toBeInTheDocument();
    expect(screen.queryByText('Answer one')).not.toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Rate your answer' }),
    ).toBeInTheDocument();
  });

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

  it('shows the Source link under the revealed answer', async () => {
    stubBackend(() =>
      json(200, {
        questions: [
          {
            ...question('one'),
            explanation: {
              uk: '',
              en: 'Scope\nSource: https://developer.mozilla.org/docs',
            },
          },
          question('two'),
        ],
      }),
    );
    await openSession();
    expect(screen.queryByText(/Source/)).not.toBeInTheDocument();

    click('Show answer');

    const answer = screen.getByRole('region', { name: 'Reference answer' });
    expect(
      within(answer).getByRole('link', { name: /developer\.mozilla\.org/ }),
    ).toHaveAttribute('href', 'https://developer.mozilla.org/docs');
  });

  it('says the Source is generated when the Question has none', async () => {
    stubBackend();
    await openSession();

    click('Show answer');

    expect(
      screen.getByRole('region', { name: 'Reference answer' }),
    ).toHaveTextContent('Source: generated');
  });

  it('can be rated without showing the answer', async () => {
    const fetchMock = stubBackend(queue, { user: member });
    await openSession(true);

    click('For Review');

    expect(await questionHeading('two')).toBeInTheDocument();
    expect(savedRequests(fetchMock)).toHaveLength(1);
  });

  it('switches the language without losing the place', async () => {
    stubBackend();
    await openSession();
    click('Skip question');

    click('UK');

    expect(screen.getByText('Питання 2 з 2')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Питання two' }),
    ).toBeInTheDocument();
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

  it('skips a question without saving', async () => {
    const fetchMock = stubBackend(queue, { user: member });
    await openSession(true);
    click('Show answer');

    click('Skip question');

    expect(await questionHeading('two')).toBeInTheDocument();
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

  it('ignores a save that ends after its Session was finished', async () => {
    let finishSaving: (response: Response) => void = () => undefined;
    stubBackend(queue, {
      user: member,
      save: () => new Promise<Response>((resolve) => (finishSaving = resolve)),
    });
    await openSession(true);
    click('Show answer');
    click('Known');
    click('Finish');
    fireEvent.click(screen.getByRole('link', { name: 'Back to Dashboard' }));
    await selectJavaScript();
    startSession();
    await questionHeading('one');

    await act(async () => finishSaving(json(200, {})));

    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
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

describe('looking at a previous question', () => {
  it('has a disabled Previous button on the first question', async () => {
    stubBackend();
    await openSession();

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  });

  it('shows the answer and result without changing or saving them', async () => {
    const fetchMock = stubBackend(queue, { user: member });
    await openSession(true);
    click('Known');
    await questionHeading('two');

    click('Previous');

    await questionHeading('one');
    expect(screen.getByText('Answer one')).toBeInTheDocument();
    expect(screen.getByText('Your result: Known')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Unknown' }),
    ).not.toBeInTheDocument();
    expect(savedRequests(fetchMock)).toHaveLength(1);
  });

  it('keeps the current question as it was left', async () => {
    stubBackend();
    await openSession();
    click('Skip question');
    await questionHeading('two');
    click('Show answer');

    click('Previous');
    expect(screen.getByText('Your result: Skipped')).toBeInTheDocument();
    click('Back to current question');

    await questionHeading('two');
    expect(screen.getByText('Answer two')).toBeInTheDocument();
  });
});

describe('place of the Previous button', () => {
  const row = () =>
    screen.getByRole('button', { name: 'Skip question' }).parentElement;

  it('stands next to Skip question on a tablet or a desktop', async () => {
    stubBackend();
    await openSession();

    expect(row()).toContainElement(
      screen.getByRole('button', { name: 'Previous' }),
    );
  });

  it('stays above the question on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    stubBackend();
    await openSession();

    expect(row()).not.toContainElement(
      screen.getByRole('button', { name: 'Previous' }),
    );
  });
});

describe('Previous on a tablet', () => {
  it('stands next to Skip question', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 1023.98px)',
    }));
    stubBackend();
    await openSession();

    expect(
      screen.getByRole('button', { name: 'Skip question' }).parentElement,
    ).toContainElement(screen.getByRole('button', { name: 'Previous' }));
  });
});
