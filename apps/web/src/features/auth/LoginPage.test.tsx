import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const refusal =
  (status: number, code: string, headers?: Record<string, string>) => () =>
    json(status, { error: { code, message: code } }, headers);

const user = { email: 'a@b.co', role: 'user' };

function stubBackend(answers: Record<string, () => Response> = {}) {
  const all: Record<string, () => Response> = {
    '/api/auth/me': () => json(200, { user: null }),
    '/api/topics': () => json(200, { topics: [] }),
    ...answers,
  };
  const fetchMock = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >((path) => Promise.resolve(all[path]!()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  );

function logIn(email = 'a@b.co', password = 'secret123') {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LoginPage', () => {
  it('logs the User in and leaves the login screen', async () => {
    stubBackend({ '/api/auth/login': () => json(200, { user }) });
    renderLogin();

    logIn();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /learned it[?] keep it!/i,
      }),
    ).toBeInTheDocument();
  });

  it('sends a User who is already logged in away', async () => {
    stubBackend({ '/api/auth/me': () => json(200, { user }) });
    renderLogin();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /learned it[?] keep it!/i,
      }),
    ).toBeInTheDocument();
  });

  it('shows the same text for wrong credentials and keeps the password', async () => {
    stubBackend({ '/api/auth/login': refusal(401, 'invalid_credentials') });
    renderLogin();

    logIn();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect.',
    );
    expect(screen.getByLabelText('Password')).toHaveValue('secret123');
  });

  it('does not call the server with empty fields', () => {
    const fetchMock = stubBackend();
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Email or password is incorrect.',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/login',
      expect.anything(),
    );
  });

  it('shows the "too many attempts" text', async () => {
    stubBackend({ '/api/auth/login': refusal(429, 'too_many_attempts') });
    renderLogin();

    logIn();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please try again later.',
    );
  });

  it('resends the email for an unverified account, then pauses for 60 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = stubBackend({
      '/api/auth/login': refusal(403, 'email_not_verified'),
      '/api/auth/resend-verification': () =>
        new Response(null, { status: 204 }),
    });
    renderLogin();
    logIn();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your email is not verified yet.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If this email is waiting for confirmation',
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/resend-verification',
      expect.objectContaining({
        body: JSON.stringify({ email: 'a@b.co', language: 'en' }),
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Resend email in 60 s' }),
    ).toBeDisabled();

    await act(() => vi.advanceTimersByTimeAsync(18_000));
    expect(
      screen.getByRole('button', { name: 'Resend email in 42 s' }),
    ).toBeDisabled();

    await act(() => vi.advanceTimersByTimeAsync(42_000));
    expect(screen.getByRole('button', { name: 'Resend email' })).toBeEnabled();
  });

  it('waits as long as the server asks when a resend is refused', async () => {
    stubBackend({
      '/api/auth/login': refusal(403, 'email_not_verified'),
      '/api/auth/resend-verification': refusal(429, 'too_many_attempts', {
        'Retry-After': '845',
      }),
    });
    renderLogin();
    logIn();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Resend email' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Resend email in 14:05' }),
    ).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many attempts. Please try again later.',
    );
  });
});
