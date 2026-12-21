import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { CodeStep } from './CodeStep.tsx';
import { PasswordStep } from './PasswordStep.tsx';
import type { TurnstileRenderOptions } from './turnstile.ts';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const refusal = (status: number, code: string) =>
  json(status, { error: { code, message: code } });

function stubFetch(response: Response) {
  const fetchMock = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const renderStep = (ui: ReactNode) =>
  render(
    <I18nProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </I18nProvider>,
  );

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

const codeProps = () => ({
  email: 'a@b.co',
  attemptId: 'attempt-1',
  onAttemptChange: vi.fn(),
  onVerified: vi.fn(),
  onChangeEmail: vi.fn(),
});

function enterCode(value: string) {
  fireEvent.change(screen.getByLabelText('Code from the email'), {
    target: { value },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

describe('CodeStep', () => {
  it('focuses its heading and offers the code for autofill', () => {
    renderStep(<CodeStep {...codeProps()} />);

    expect(
      screen.getByRole('heading', { name: 'Enter the code' }),
    ).toHaveFocus();
    expect(screen.getByLabelText('Code from the email')).toHaveAttribute(
      'autocomplete',
      'one-time-code',
    );
  });

  it('does not call the server for a code that is not 6 digits', () => {
    const fetchMock = stubFetch(json(200, {}));
    renderStep(<CodeStep {...codeProps()} />);
    enterCode('12a');

    expect(
      screen.getByLabelText('Code from the email'),
    ).toHaveAccessibleDescription('Enter the 6 digits.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes a right code on', async () => {
    stubFetch(new Response(null, { status: 204 }));
    const props = codeProps();
    renderStep(<CodeStep {...props} />);
    enterCode('012345');

    await vi.waitFor(() =>
      expect(props.onVerified).toHaveBeenCalledWith('012345'),
    );
  });

  it('shows why a code was refused', async () => {
    stubFetch(refusal(400, 'invalid_or_expired_code'));
    renderStep(<CodeStep {...codeProps()} />);
    enterCode('000000');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The code is wrong or no longer works',
    );
  });

  it('allows a new code after 60 seconds, within the same attempt', async () => {
    vi.useFakeTimers();
    const fetchMock = stubFetch(json(200, { attemptId: 'attempt-1' }));
    const props = codeProps();
    renderStep(<CodeStep {...props} />);

    expect(
      screen.getByRole('button', { name: /Resend code in/ }),
    ).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register/request-code',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'a@b.co',
          language: 'en',
          attemptId: 'attempt-1',
          turnstileToken: 'test-token',
        }),
      }),
    );
    expect(props.onAttemptChange).toHaveBeenCalledWith('attempt-1');
    expect(screen.getByRole('status')).toHaveTextContent('A new code');
  });

  it('keeps Resend code disabled until the human check gives a token, and asks for a new one after each resend', async () => {
    const options: TurnstileRenderOptions[] = [];
    window.turnstile = {
      render: (_container, given) => {
        options.push(given);
        return `widget-${options.length}`;
      },
      remove: () => undefined,
    };
    const fetchMock = stubFetch(json(200, { attemptId: 'attempt-1' }));
    renderStep(
      <CodeStep {...codeProps()} initialError="invalid_or_expired_code" />,
    );

    await vi.waitFor(() => expect(options).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();

    act(() => options[0]?.callback('token-1'));
    const resend = screen.getByRole('button', { name: 'Resend code' });
    expect(resend).toBeEnabled();
    fireEvent.click(resend);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register/request-code',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'a@b.co',
          language: 'en',
          attemptId: 'attempt-1',
          turnstileToken: 'token-1',
        }),
      }),
    );
    await vi.waitFor(() => expect(options).toHaveLength(2));
  });

  it('shows the error when the human check is refused on a resend', async () => {
    stubFetch(refusal(400, 'captcha_failed'));
    renderStep(
      <CodeStep {...codeProps()} initialError="invalid_or_expired_code" />,
    );
    const resend = screen.getByRole('button', { name: 'Resend code' });
    await vi.waitFor(() => expect(resend).toBeEnabled());
    fireEvent.click(resend);

    await vi.waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The human check failed. Please try again.',
      ),
    );
  });

  it('waits as long as the server asks when a resend is refused', async () => {
    vi.useFakeTimers();
    stubFetch(
      new Response(JSON.stringify({ error: { code: 'too_many_attempts' } }), {
        status: 429,
        headers: { 'Retry-After': '845' },
      }),
    );
    renderStep(<CodeStep {...codeProps()} />);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    });

    expect(
      screen.getByRole('button', { name: 'Resend code in 14:05' }),
    ).toBeDisabled();
  });
});

const passwordProps = () => ({
  email: 'a@b.co',
  attemptId: 'attempt-1',
  code: '012345',
  onCodeRejected: vi.fn(),
  onDone: vi.fn(),
});

function choosePassword(value: string) {
  fireEvent.change(screen.getByLabelText('Password'), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('PasswordStep', () => {
  it('refuses a short password without calling the server', () => {
    const fetchMock = stubFetch(json(201, {}));
    renderStep(<PasswordStep {...passwordProps()} />);
    choosePassword('1234567');

    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Password is too short: use 8 to 128 characters.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('completes the registration and gives the User', async () => {
    const user = { email: 'a@b.co', role: 'user' };
    stubFetch(json(201, { user }));
    const props = passwordProps();
    renderStep(<PasswordStep {...props} />);
    choosePassword('secret123');

    await vi.waitFor(() => expect(props.onDone).toHaveBeenCalledWith(user));
  });

  it('saves a new password through the reset endpoint in the reset flow', async () => {
    const user = { email: 'a@b.co', role: 'user' };
    const fetchMock = stubFetch(json(200, { user }));
    const props = passwordProps();
    renderStep(<PasswordStep {...props} flow="reset" />);
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));

    await vi.waitFor(() => expect(props.onDone).toHaveBeenCalledWith(user));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/password-reset/complete',
      expect.anything(),
    );
  });

  it('goes back when the code stopped working', async () => {
    stubFetch(refusal(400, 'invalid_or_expired_code'));
    const props = passwordProps();
    renderStep(<PasswordStep {...props} />);
    choosePassword('secret123');

    await vi.waitFor(() => expect(props.onCodeRejected).toHaveBeenCalled());
  });

  it('offers to log in when the email is taken', async () => {
    stubFetch(refusal(409, 'email_taken'));
    renderStep(<PasswordStep {...passwordProps()} />);
    choosePassword('secret123');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This email is already registered.',
    );
    expect(
      screen.getByRole('link', { name: 'Log in instead' }),
    ).toHaveAttribute('href', '/login');
  });
});
