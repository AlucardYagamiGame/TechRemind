import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const refusal =
  (status: number, code: string, fields?: Record<string, string>) => () =>
    json(status, { error: { code, message: code, fields } });

const created = () => json(201, { status: 'verification_email_sent' });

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

const renderRegister = () =>
  render(
    <MemoryRouter initialEntries={['/register']}>
      <App />
    </MemoryRouter>,
  );

function createAccount(email = 'a@b.co', password = 'secret123') {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('RegisterPage', () => {
  it('shows what is wrong with the fields and does not call the server', () => {
    const fetchMock = stubBackend();
    renderRegister();

    createAccount('name@example', 'abc12');

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Password is too short: use 8 to 128 characters.',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/register',
      expect.anything(),
    );
  });

  it('refuses a password longer than 128 characters', () => {
    stubBackend();
    renderRegister();

    createAccount('a@b.co', 'a'.repeat(129));

    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Password is too long: use 8 to 128 characters.',
    );
  });

  it('shows a field the server refused', async () => {
    stubBackend({
      '/api/auth/register': refusal(400, 'validation_error', {
        email: 'invalid_email',
      }),
    });
    renderRegister();

    createAccount();

    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('replaces the form with "Check your email", with the resend pause running', async () => {
    const fetchMock = stubBackend({ '/api/auth/register': created });
    renderRegister();

    createAccount('  a@b.co  ');

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Check your email',
    });
    expect(heading).toHaveFocus();
    expect(screen.getByText('a@b.co')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Resend email in 60 s' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('link', { name: 'Back to log in' }),
    ).toHaveAttribute('href', '/login');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'a@b.co',
          password: 'secret123',
          language: 'en',
        }),
      }),
    );
  });

  it('offers to log in when the email is already registered', async () => {
    stubBackend({ '/api/auth/register': refusal(409, 'email_taken') });
    renderRegister();

    createAccount();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This email is already registered. Log in instead.',
    );
    expect(
      screen.getByRole('link', { name: 'Log in instead' }),
    ).toHaveAttribute('href', '/login');
  });

  it('lets the person resend at once when the email did not go out', async () => {
    stubBackend({
      '/api/auth/register': refusal(502, 'email_send_failed'),
      '/api/auth/resend-verification': () =>
        new Response(null, { status: 204 }),
    });
    renderRegister();
    createAccount();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not send the email, try again with Resend.',
    );
    expect(
      screen.queryByRole('heading', { name: 'Check your email' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If this email is waiting for confirmation',
    );
  });

  it.each([
    [429, 'too_many_attempts', 'Too many attempts. Please try again later.'],
    [
      503,
      'email_daily_limit_reached',
      'We cannot send emails right now, please try again later.',
    ],
  ])('keeps the form after %i %s', async (status, code, text) => {
    stubBackend({ '/api/auth/register': refusal(status, code) });
    renderRegister();

    createAccount();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Password')).toHaveValue('secret123');
    expect(
      screen.queryByRole('button', { name: 'Resend email' }),
    ).not.toBeInTheDocument();
  });

  it('sends a User who is already logged in away', async () => {
    stubBackend({
      '/api/auth/me': () =>
        json(200, { user: { email: 'a@b.co', role: 'user' } }),
    });
    renderRegister();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /learned it[?] keep it!/i,
      }),
    ).toBeInTheDocument();
  });
});
