import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const text = (value: string) => ({ uk: value, en: value });

const question = (id: string, explanation: string | null) => ({
  id,
  slug: id,
  topicSlug: 'javascript',
  mode: 'quiz',
  prompt: text(`Prompt ${id}`),
  answer: text(`Answer ${id}`),
  explanation: explanation ? text(explanation) : null,
  status: 'new',
  options: [
    { text: text('First'), isCorrect: false },
    { text: text('Second'), isCorrect: true },
  ],
});

function stubBackend({
  user,
  save = () => json(200, {}),
}: { user?: boolean; save?: () => Promise<Response> | Response } = {}) {
  const topic = {
    slug: 'javascript',
    name: text('JavaScript Core'),
    description: text(''),
    quizEnabled: true,
    questionCount: 2,
    ...(user ? { reviewedCount: 0, readinessPercent: 0 } : {}),
  };
  const fetchMock = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >((path) => {
    if (path === '/api/sessions') {
      return Promise.resolve(
        json(200, {
          questions: [question('one', 'Because'), question('two', null)],
        }),
      );
    }
    if (path.startsWith('/api/progress/')) return Promise.resolve(save());
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [topic] }));
    return Promise.resolve(
      json(200, { user: user ? { email: 'a@b.co', role: 'user' } : null }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function openQuiz(asUser = false) {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  if (asUser) await screen.findByText('Reviewed 0 / 2');
  fireEvent.click(
    await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
  );
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Mode' })).getByRole('button', {
      name: 'Quiz',
    }),
  );
  const setup = within(
    screen.getByRole('complementary', { name: 'Start a session' }),
  );
  fireEvent.click(setup.getByRole('button', { name: 'Start session' }));
  await screen.findByRole('heading', { level: 1, name: 'Prompt one' });
}

const option = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Answer options' })).getByRole(
    'button',
    { name },
  );
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
const saved = (fetchMock: ReturnType<typeof stubBackend>) =>
  fetchMock.mock.calls
    .filter(([path]) => path.startsWith('/api/progress/'))
    .map(([path, init]) => [path, JSON.parse(init?.body as string)]);

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Quiz', () => {
  it('shows every option once without marking the correct one', async () => {
    stubBackend();
    await openQuiz();

    const options = within(
      screen.getByRole('group', { name: 'Answer options' }),
    ).getAllByRole('button');
    expect(options.map((item) => item.textContent)).toEqual([
      'AFirst',
      'BSecond',
    ]);
    expect(screen.queryByText('Correct')).not.toBeInTheDocument();
  });

  it('marks a wrong choice, shows the right one and the explanation, and locks the options', async () => {
    stubBackend();
    await openQuiz();

    fireEvent.click(option(/First/));

    expect(option(/First/)).toHaveTextContent('Your answer');
    expect(option(/Second/)).toHaveTextContent('Correct');
    expect(option(/Second/)).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Because');
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  });

  it('shows only the right option when there is no explanation', async () => {
    stubBackend();
    await openQuiz();
    click('Skip question');

    fireEvent.click(option(/First/));

    expect(option(/Second/)).toHaveTextContent('Correct');
    expect(screen.queryByText('Why')).not.toBeInTheDocument();
  });

  it('says only "Correct." to a Guest and saves nothing', async () => {
    const fetchMock = stubBackend();
    await openQuiz();

    fireEvent.click(option(/Second/));

    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
    expect(screen.queryByText('Because')).not.toBeInTheDocument();
    expect(saved(fetchMock)).toEqual([]);
  });

  it.each([
    [/Second/, 'known'],
    [/First/, 'unknown'],
  ])('saves the choice %s of a User as %s', async (name, status) => {
    const fetchMock = stubBackend({ user: true });
    await openQuiz(true);

    await act(async () => fireEvent.click(option(name)));

    expect(saved(fetchMock)).toEqual([['/api/progress/one', { status }]]);
  });

  it('says "marked as Known" only after the save succeeded', async () => {
    let finish: (response: Response) => void = () => undefined;
    stubBackend({
      user: true,
      save: () => new Promise<Response>((resolve) => (finish = resolve)),
    });
    await openQuiz(true);

    fireEvent.click(option(/Second/));

    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.queryByText(/marked as Known/)).not.toBeInTheDocument();

    await act(async () => finish(json(200, {})));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Correct — marked as Known.',
    );
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
  });

  it('explains a failed save and still lets the User move on', async () => {
    stubBackend({ user: true, save: () => json(500, {}) });
    await openQuiz(true);

    fireEvent.click(option(/Second/));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t save your answer.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
    click('Next question');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Prompt two' }),
    ).toBeInTheDocument();
  });

  it('skips without saving', async () => {
    const fetchMock = stubBackend({ user: true });
    await openQuiz(true);

    click('Skip question');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Prompt two' }),
    ).toBeInTheDocument();
    expect(saved(fetchMock)).toEqual([]);
  });
});

describe('looking at a previous Quiz question', () => {
  it('shows the correct option and the explanation without saving again', async () => {
    const fetchMock = stubBackend({ user: true });
    await openQuiz(true);
    fireEvent.click(option(/First/));
    await screen.findByRole('button', { name: 'Next question' });
    click('Next question');

    click('Previous');

    const options = within(
      screen.getByRole('list', { name: 'Answer options' }),
    );
    expect(options.getByText('Correct')).toBeInTheDocument();
    expect(options.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Because')).toBeInTheDocument();
    expect(screen.getByText('Your result: Unknown')).toBeInTheDocument();
    expect(saved(fetchMock)).toHaveLength(1);
  });
});
