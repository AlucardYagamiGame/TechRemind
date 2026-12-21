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
  questionCount: 40,
};

const security = {
  slug: 'http-web-security',
  name: { uk: 'HTTP та безпека', en: 'HTTP and security' },
  description: { uk: '', en: '' },
  quizEnabled: false,
  questionCount: 20,
};

function stubBackend(
  topics: () => Promise<Response> | Response,
  user: unknown = null,
) {
  const fetchMock = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >((path) =>
    path === '/api/topics'
      ? Promise.resolve(topics())
      : Promise.resolve(json(200, { user })),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const renderDashboard = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Dashboard', () => {
  it('shows a Guest every Topic with its question count and quiz state, without progress', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();

    expect(
      screen.getByRole('status', { name: 'Loading topics' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Questions: 40')).toBeInTheDocument();
    expect(screen.getByText('Quiz ready')).toBeInTheDocument();
    expect(
      screen.getByText('Quiz is still in development'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Reviewed/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('img', { name: /Readiness/ }),
    ).not.toBeInTheDocument();
    const header = within(screen.getByRole('banner'));
    expect(header.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(
      header.getByRole('link', { name: 'Create account' }),
    ).toHaveAttribute('href', '/register');
  });

  it('shows a User Reviewed and Readiness and no login links', async () => {
    stubBackend(
      () =>
        json(200, {
          topics: [{ ...javascript, reviewedCount: 31, readinessPercent: 78 }],
        }),
      { email: 'a@b.co', role: 'user' },
    );

    renderDashboard();

    expect(await screen.findByText('Reviewed 31 / 40')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Readiness 78%' }),
    ).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(
        screen.queryByRole('link', { name: 'Log in' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('shows the error and loads the Topics again on request', async () => {
    const answers = [
      json(500, { error: { code: 'internal_error', message: 'x' } }),
      json(200, { topics: [javascript] }),
    ];
    stubBackend(() => answers.shift()!);

    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t load topics',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('unselects and disables a Topic without quiz in Quiz mode and says why', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));

    expect(
      screen.getByRole('checkbox', { name: 'HTTP and security' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: 'HTTP and security' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent(
      '“HTTP and security” was unselected: its quiz is still in development.',
    );
    expect(
      screen.getByRole('button', { name: 'Clear selection' }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
