import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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
  prompt: { uk: id, en: id },
  answer: { uk: id, en: id },
  explanation: null,
  status: 'new',
});

const queue = () => json(200, { questions: [question('one'), question('two')] });

function stubBackend(session: () => Promise<Response> | Response = queue) {
  const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>((path) => {
    if (path === '/api/sessions') return Promise.resolve(session());
    if (path === '/api/topics') return Promise.resolve(json(200, { topics: [javascript] }));
    return Promise.resolve(json(200, { user: null }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const selectJavaScript = async () => fireEvent.click(await screen.findByRole('checkbox', { name: 'JavaScript Core' }));

const setup = () => within(screen.getByRole('complementary', { name: 'Start a session' }));

const startSession = () => fireEvent.click(setup().getByRole('button', { name: 'Start session' }));

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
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
    const progress = screen.getByRole('progressbar', { name: 'Session progress' });
    expect(progress).toHaveAttribute('aria-valuenow', '1');
    expect(progress).toHaveAttribute('aria-valuemax', '2');
    const call = fetchMock.mock.calls.find(([path]) => path === '/api/sessions');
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
    fireEvent.click(within(screen.getByRole('group', { name: 'Mode' })).getByRole('button', { name: 'Quiz' }));

    fireEvent.click(within(screen.getByRole('region', { name: 'Session' })).getByRole('button', { name: /^Start/ }));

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
    stubBackend(() => json(429, { error: { code: 'too_many_requests', message: 'x' } }));
    renderApp();
    await selectJavaScript();

    startSession();

    expect(await setup().findByText('Too many requests, please wait a moment.')).toBeInTheDocument();
    expect(setup().getByRole('button', { name: 'Start session' })).toBeEnabled();
  });

  it('does not pull the User back after they left the Dashboard', async () => {
    let answer: (response: Response) => void = () => undefined;
    stubBackend(() => new Promise<Response>((resolve) => (answer = resolve)));
    renderApp();
    await selectJavaScript();
    startSession();

    fireEvent.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Log in' }));
    await act(async () => answer(queue()));

    expect(screen.queryByText('Question 1 of 2')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('Session page', () => {
  it('goes back to the Dashboard on Finish', async () => {
    stubBackend();
    renderApp();
    await selectJavaScript();
    startSession();

    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Interview Preparation' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Session progress' })).not.toBeInTheDocument();
  });

  it('opens the Dashboard when there is no Session', async () => {
    stubBackend();

    renderApp('/session');

    expect(await screen.findByRole('heading', { level: 1, name: 'Interview Preparation' })).toBeInTheDocument();
  });
});
