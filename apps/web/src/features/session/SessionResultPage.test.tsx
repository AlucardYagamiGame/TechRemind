import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const topic = {
  slug: 'javascript',
  name: { uk: 'JavaScript', en: 'JavaScript Core' },
  description: { uk: '', en: '' },
  quizEnabled: true,
  questionCount: 3,
};

const question = (id: string) => ({
  id,
  slug: id,
  topicSlug: 'javascript',
  mode: 'self_check',
  prompt: { uk: `Питання ${id}`, en: `Prompt ${id}` },
  answer: { uk: `Відповідь ${id}`, en: `Answer ${id}` },
  explanation: null,
  status: 'new',
});

function stubBackend({ user = false } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => {
      if (path === '/api/sessions')
        return Promise.resolve(
          json(200, { questions: ['1', '2', '3'].map(question) }),
        );
      if (path.startsWith('/api/progress/'))
        return Promise.resolve(json(500, {}));
      if (path === '/api/topics') {
        return Promise.resolve(
          json(200, {
            topics: [
              user
                ? { ...topic, reviewedCount: 0, readinessPercent: 0 }
                : topic,
            ],
          }),
        );
      }
      return Promise.resolve(
        json(200, { user: user ? { email: 'a@b.co', role: 'user' } : null }),
      );
    }),
  );
}

const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

async function startSession(asUser = false) {
  renderApp();
  if (asUser) await screen.findByText('Reviewed 0 / 3');
  fireEvent.click(
    await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
  );
  const setup = within(
    screen.getByRole('complementary', { name: 'Start a session' }),
  );
  fireEvent.click(setup.getByRole('button', { name: 'Start session' }));
  await screen.findByRole('heading', { level: 1, name: 'Prompt 1' });
}

function rate(rating: string) {
  click('Show answer');
  click(rating);
}

const count = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling;

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Session Result', () => {
  it('shows the percentage without the skipped Questions, and the four counts', async () => {
    stubBackend();
    await startSession();

    rate('Known');
    rate('For Review');
    click('Skip question');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Session Result' }),
    ).toHaveFocus();
    expect(
      screen.getByText('Self-Check · 3 questions · 1 of 2 known'),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Known 50%' })).toBeInTheDocument();
    expect(count('Known')).toHaveTextContent('1');
    expect(count('For Review')).toHaveTextContent('1');
    expect(count('Unknown')).toHaveTextContent('0');
    expect(count('Skipped')).toHaveTextContent('1');
  });
});
