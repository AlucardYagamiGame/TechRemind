import { fireEvent, render, screen, within } from '@testing-library/react';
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

  it('says only "Correct." to a Guest and saves nothing', async () => {
    const fetchMock = stubBackend();
    await openQuiz();

    fireEvent.click(option(/Second/));

    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
    expect(screen.queryByText('Because')).not.toBeInTheDocument();
    expect(saved(fetchMock)).toEqual([]);
  });
});
