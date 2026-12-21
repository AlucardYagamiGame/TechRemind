import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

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

async function sendEmail(email = 'a@b.co') {
  type('Email', email);
  const button = screen.getByRole('button', { name: 'Get the code' });
  await vi.waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name });

async function reachPassword() {
  await sendEmail();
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

  it('sends the token of the human check with the request', async () => {
    const fetchMock = stubBackend({
      '/api/auth/register/request-code': codeSent,
    });
    renderRegister();
    await sendEmail();

    await heading('Enter the code');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register/request-code',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'a@b.co',
          language: 'en',
          turnstileToken: 'test-token',
        }),
      }),
    );
  });
});
