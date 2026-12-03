import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const refusal = (status: number, code: string) => () =>
  json(status, { error: { code, message: code } });

const user = { email: 'a@b.co', role: 'user' };
const confirmed = () => json(200, { user });

type Answer = () => Response | Promise<Response>;

function stubBackend(answers: Record<string, Answer> = {}) {
  const all: Record<string, Answer> = {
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

const verifyCalls = (fetchMock: ReturnType<typeof stubBackend>) =>
  fetchMock.mock.calls.filter(([path]) => path === '/api/auth/verify-email');

function Address() {
  const { pathname, search } = useLocation();
  return <div data-testid="address">{pathname + search}</div>;
}

const open = (address = '/verify-email?token=abc123') =>
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[address]}>
        <App />
        <Address />
      </MemoryRouter>
    </StrictMode>,
  );

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('VerifyEmailPage', () => {
  it('confirms the email exactly once and removes the token from the address', () => {
    const fetchMock = stubBackend({
      '/api/auth/verify-email': () => new Promise<Response>(() => undefined),
    });

    open();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Confirming your email…',
    );
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/verify-email$/);
    expect(verifyCalls(fetchMock)).toHaveLength(1);
    expect(verifyCalls(fetchMock)[0]![1]).toMatchObject({
      body: JSON.stringify({ token: 'abc123' }),
    });
  });

  it('goes to the start page with a message that can be closed', async () => {
    stubBackend({ '/api/auth/verify-email': confirmed });

    open();

    expect(
      await screen.findByText('Your email is verified, you are logged in.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/$/);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(
      screen.queryByText('Your email is verified, you are logged in.'),
    ).not.toBeInTheDocument();
  });

  it('explains that a used or expired link no longer works, also to a logged in User', async () => {
    stubBackend({
      '/api/auth/me': () => json(200, { user }),
      '/api/auth/verify-email': refusal(400, 'invalid_or_expired_link'),
    });

    open();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link no longer works',
    );
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(
      screen.getByRole('link', { name: 'Go to the Dashboard' }),
    ).toHaveAttribute('href', '/');
  });

  it('does not call the server for an address without a token', () => {
    const fetchMock = stubBackend();

    open('/verify-email');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This link no longer works',
    );
    expect(verifyCalls(fetchMock)).toHaveLength(0);
  });

  it('sends a new link to the typed email', async () => {
    const fetchMock = stubBackend({
      '/api/auth/resend-verification': () =>
        new Response(null, { status: 204 }),
    });
    open('/verify-email');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'a@b.co' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));

    expect(
      await screen.findByText(/If this email is waiting for confirmation/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Resend email in 60 s' }),
    ).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/resend-verification',
      expect.objectContaining({
        body: JSON.stringify({ email: 'a@b.co', language: 'en' }),
      }),
    );
  });

  it('shows a wrong or empty email under the field', async () => {
    stubBackend({
      '/api/auth/resend-verification': refusal(400, 'validation_error'),
    });
    open('/verify-email');

    fireEvent.click(screen.getByRole('button', { name: 'Resend email' }));

    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(
      screen.queryByText('Check the fields and try again.'),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      'the server cannot be reached',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Cannot reach the server.',
    ],
    [
      'the server fails',
      refusal(500, 'internal_error'),
      'Something went wrong.',
    ],
  ])(
    'offers to try the same link again when %s',
    async (_case, firstAnswer: Answer, text) => {
      let attempt = 0;
      const fetchMock = stubBackend({
        '/api/auth/verify-email': () =>
          attempt++ === 0 ? firstAnswer() : confirmed(),
      });
      open();
      expect(await screen.findByRole('alert')).toHaveTextContent(text);
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'We could not confirm your email',
        }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(
        await screen.findByText('Your email is verified, you are logged in.'),
      ).toBeInTheDocument();
      expect(verifyCalls(fetchMock).map(([, init]) => init?.body)).toEqual([
        JSON.stringify({ token: 'abc123' }),
        JSON.stringify({ token: 'abc123' }),
      ]);
    },
  );
});
