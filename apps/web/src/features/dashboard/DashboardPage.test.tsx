import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { verifiedState } from '../../lib/verifiedState.ts';
import { DashboardPage } from './DashboardPage.tsx';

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

  it('shows a User no suggested Topics', async () => {
    stubBackend(
      () =>
        json(200, {
          topics: [{ ...security, reviewedCount: 0, readinessPercent: 0 }],
        }),
      { email: 'a@b.co', role: 'user' },
    );

    renderDashboard();
    await screen.findByText('Reviewed 0 / 20');

    expect(
      screen.queryByRole('region', { name: 'Needs attention' }),
    ).not.toBeInTheDocument();
  });

  it('switches the Topic names with the interface language', async () => {
    stubBackend(() => json(200, { topics: [security] }));

    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'UK' }));

    expect(
      await screen.findByRole('heading', { name: 'HTTP та безпека' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Квіз ще в розробці')).toBeInTheDocument();
  });

  it('says that there are no Topics yet', async () => {
    stubBackend(() => json(200, { topics: [] }));

    renderDashboard();

    expect(await screen.findByText('No topics yet')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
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

  it('says that the server cannot be reached', async () => {
    stubBackend(() => Promise.reject(new TypeError('Failed to fetch')));

    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot reach the server.',
    );
  });

  it('starts in Self-Check with every Topic selectable and none selected', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();

    expect(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'HTTP and security' }),
    ).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Self-Check' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Quiz' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('0 of 2 selected')).toBeInTheDocument();
  });

  it('selects one Topic, then all, then clears the selection', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );

    expect(
      screen.getByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeChecked();
    expect(screen.getByText('1 of 2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByText('2 of 2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByText('0 of 2 selected')).toBeInTheDocument();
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

  it('names every Topic that Quiz mode unselected and drops the message in Self-Check', async () => {
    const react = {
      ...security,
      slug: 'react',
      name: { uk: 'React', en: 'React' },
    };
    stubBackend(() => json(200, { topics: [javascript, security, react] }));

    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiz' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      '“HTTP and security”, “React” were unselected: their quizzes are still in development.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Self-Check' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'HTTP and security' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('checkbox', { name: 'HTTP and security' }),
    ).not.toBeChecked();
  });

  it('shows no message when Quiz mode unselects nothing and offers nothing to select without quizzes', async () => {
    stubBackend(() => json(200, { topics: [security] }));

    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Quiz' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select all' })).toBeDisabled();
  });

  it('has nothing to set up and no way to start without a selected Topic', async () => {
    stubBackend(() => json(200, { topics: [javascript] }));

    renderDashboard();
    await screen.findByRole('checkbox', { name: 'JavaScript Core' });

    expect(
      screen.getByRole('button', { name: 'Start session' }),
    ).toBeDisabled();
    expect(screen.getByRole('slider', { name: 'Questions' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'All 1' })).toBeDisabled();
    expect(
      screen.getByText('Select topic cards to add them here.'),
    ).toBeInTheDocument();
  });

  it('starts the slider at 20 and keeps it in step with the presets', async () => {
    stubBackend(() => json(200, { topics: [javascript] }));

    renderDashboard();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );

    const slider = screen.getByRole('slider', { name: 'Questions' });
    expect(slider).toHaveValue('20');
    expect(slider).toHaveAttribute('max', '40');
    expect(screen.getByRole('button', { name: 'Medium 20' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hard 30' }));
    expect(slider).toHaveValue('30');
    expect(screen.getByRole('button', { name: 'Hard 30' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.change(slider, { target: { value: '7' } });
    expect(screen.getByRole('button', { name: 'Easy 10' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.change(slider, { target: { value: '40' } });
    expect(screen.getByRole('button', { name: 'All 40' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('lowers the slider when the selection shrinks and starts again after it was empty', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Select all' }));
    const slider = screen.getByRole('slider', { name: 'Questions' });
    fireEvent.change(slider, { target: { value: '55' } });

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove JavaScript Core' }),
    );
    expect(slider).toHaveValue('20');
    expect(slider).toHaveAttribute('max', '20');
    expect(
      screen.getByRole('checkbox', { name: 'JavaScript Core' }),
    ).not.toBeChecked();

    fireEvent.change(slider, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('0 of 2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'JavaScript Core' }));
    expect(slider).toHaveValue('20');
  });

  it('keeps the bottom bar off until a Topic is selected, then sums up the selection', async () => {
    stubBackend(() => json(200, { topics: [javascript, security] }));

    renderDashboard();
    await screen.findByRole('checkbox', { name: 'JavaScript Core' });
    const bar = within(screen.getByRole('region', { name: 'Session' }));

    expect(bar.getByText('Select topics to start')).toBeInTheDocument();
    expect(
      bar.getByRole('button', { name: 'Question settings' }),
    ).toBeDisabled();
    expect(bar.getByRole('button', { name: /^Start/ })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(bar.getByText('Topics: 2 · Questions: 20')).toBeInTheDocument();
    expect(bar.getByRole('button', { name: /^Start/ })).toBeEnabled();
  });

  it('opens the settings from the bottom bar and goes back to it', async () => {
    stubBackend(() => json(200, { topics: [javascript] }));

    renderDashboard();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );
    expect(
      screen.queryByRole('button', { name: 'Close settings' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Question settings' }));
    expect(screen.getByRole('button', { name: 'Back' })).toHaveFocus();
    expect(
      screen.queryByRole('region', { name: 'Session' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    expect(
      screen.getByRole('button', { name: 'Question settings' }),
    ).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Question settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      screen.queryByRole('button', { name: 'Back' }),
    ).not.toBeInTheDocument();
  });

  it('closes the settings when the last Topic is removed', async () => {
    stubBackend(() => json(200, { topics: [javascript] }));

    renderDashboard();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Question settings' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove JavaScript Core' }),
    );

    expect(
      screen.queryByRole('button', { name: 'Back' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Session' })).toHaveTextContent(
      'Select topics to start',
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'JavaScript Core' }));
    expect(
      screen.queryByRole('button', { name: 'Back' }),
    ).not.toBeInTheDocument();
  });

  it('loads the Topics again when the User becomes a Guest and keeps the selection', async () => {
    const topics = vi
      .fn<() => Response>()
      .mockReturnValueOnce(
        json(200, {
          topics: [{ ...javascript, reviewedCount: 31, readinessPercent: 78 }],
        }),
      )
      .mockReturnValueOnce(json(200, { topics: [javascript] }));
    stubBackend(topics);
    const page = (isGuest: boolean) => (
      <I18nProvider>
        <MemoryRouter
          initialEntries={[{ pathname: '/', state: verifiedState }]}
        >
          <DashboardPage
            isGuest={isGuest}
            onStart={() => Promise.resolve()}
            onStartShortcut={() => Promise.resolve()}
          />
        </MemoryRouter>
      </I18nProvider>
    );

    const { rerender } = render(page(false));
    expect(await screen.findByText('Reviewed 31 / 40')).toBeInTheDocument();
    expect(
      screen.getByText('Your email is verified, you are logged in.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'JavaScript Core' }));

    rerender(page(true));

    expect(screen.queryByText('Reviewed 31 / 40')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Your email is verified, you are logged in.'),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('checkbox', { name: 'JavaScript Core' }),
    ).toBeChecked();
    expect(
      screen.queryByRole('img', { name: /Readiness/ }),
    ).not.toBeInTheDocument();
    expect(topics).toHaveBeenCalledTimes(2);
  });

  it('is the page for an unknown address', async () => {
    stubBackend(() => json(200, { topics: [] }));

    renderDashboard('/nothing-here');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Learned it? Keep it!',
    );
    expect(await screen.findByText('No topics yet')).toBeInTheDocument();
  });
});

describe('Dashboard shortcuts', () => {
  const stubShortcuts = (shortcuts: () => Response) => {
    const fetchMock = vi.fn<(path: string) => Promise<Response>>((path) => {
      if (path === '/api/topics')
        return Promise.resolve(json(200, { topics: [javascript] }));
      if (path === '/api/sessions/shortcuts')
        return Promise.resolve(shortcuts());
      return Promise.resolve(json(200, { user: null }));
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('does not ask a Guest for shortcut counts and shows the warm-up', async () => {
    const fetchMock = stubShortcuts(() => json(200, {}));

    renderDashboard();

    expect(await screen.findByText('5-minute warm-up')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/sessions/shortcuts',
      expect.anything(),
    );
  });

  it('hides the cards when the counts cannot be loaded', async () => {
    stubShortcuts(() => json(500, { error: { code: 'internal_error' } }));
    const page = (
      <I18nProvider>
        <MemoryRouter>
          <DashboardPage
            isGuest={false}
            onStart={() => Promise.resolve()}
            onStartShortcut={() => Promise.resolve()}
          />
        </MemoryRouter>
      </I18nProvider>
    );

    render(page);

    expect(
      await screen.findByRole('heading', { name: 'JavaScript Core' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('5-minute warm-up')).not.toBeInTheDocument();
  });

  it('shows a User with progress both cards', async () => {
    stubShortcuts(() =>
      json(200, { unknownCount: 3, forReviewCount: 1, hasProgress: true }),
    );
    render(
      <I18nProvider>
        <MemoryRouter>
          <DashboardPage
            isGuest={false}
            onStart={() => Promise.resolve()}
            onStartShortcut={() => Promise.resolve()}
          />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(
      await screen.findByText('Questions picked for you: 3'),
    ).toBeInTheDocument();
    expect(screen.getByText('Questions due for review: 1')).toBeInTheDocument();
  });
});
