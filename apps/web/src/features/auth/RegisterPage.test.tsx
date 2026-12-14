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

const codeSent = () => json(200, { attemptId: 'attempt-1' });
const accepted = () => new Response(null, { status: 204 });
const newUser = () => json(201, { user: { email: 'a@b.co', role: 'user' } });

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

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

function sendEmail(email = 'a@b.co') {
  type('Email', email);
  press('Get the code');
}

const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name });

async function reachPassword() {
  sendEmail();
  await heading('Enter the code');
  type('Code from the email', '012345');
  press('Continue');
  await heading('Choose a password');
}

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('RegisterPage', () => {
  it('asks for the email only and does not send a wrong one', () => {
    const fetchMock = stubBackend();
    renderRegister();
    sendEmail('name@example');

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/register/request-code',
      expect.anything(),
    );
  });

  it('goes from email to code to password and lands logged in with the confirmation', async () => {
    stubBackend({
      '/api/auth/register/request-code': codeSent,
      '/api/auth/register/check-code': accepted,
      '/api/auth/register/complete': newUser,
    });
    renderRegister();
    await reachPassword();
    type('Password', 'secret123');
    press('Create account');

    expect(
      await screen.findByText('Your email is verified, you are logged in.'),
    ).toBeInTheDocument();
  });

  it('returns to the email step with the address kept', async () => {
    stubBackend({ '/api/auth/register/request-code': codeSent });
    renderRegister();
    sendEmail('  a@b.co  ');
    await heading('Enter the code');
    press('Change email');

    expect(screen.getByLabelText('Email')).toHaveValue('a@b.co');
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('returns to the code step when the code stopped working, with resend open', async () => {
    stubBackend({
      '/api/auth/register/request-code': codeSent,
      '/api/auth/register/check-code': accepted,
      '/api/auth/register/complete': refusal(400, 'invalid_or_expired_code'),
    });
    renderRegister();
    await reachPassword();
    type('Password', 'secret123');
    press('Create account');

    await heading('Enter the code');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The code is wrong or no longer works',
    );
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled();
  });

  it('offers to log in when the email is already registered', async () => {
    stubBackend({
      '/api/auth/register/request-code': refusal(409, 'email_taken'),
    });
    renderRegister();
    sendEmail();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This email is already registered. Log in instead.',
    );
    expect(
      screen.getByRole('link', { name: 'Log in instead' }),
    ).toHaveAttribute('href', '/login');
  });

  it.each([
    [502, 'email_send_failed', 'please try again.'],
    [429, 'too_many_attempts', 'Too many attempts. Please try again later.'],
    [
      503,
      'email_daily_limit_reached',
      'We cannot send emails right now, please try again later.',
    ],
  ])('stays on the email step after %i %s', async (status, code, text) => {
    stubBackend({
      '/api/auth/register/request-code': refusal(status, code),
    });
    renderRegister();
    sendEmail();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Email')).toHaveValue('a@b.co');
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
