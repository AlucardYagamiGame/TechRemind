import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { CodeStep } from './CodeStep.tsx';
import { PasswordStep } from './PasswordStep.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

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
  it('passes a right code on', async () => {
    stubFetch(new Response(null, { status: 204 }));
    const props = codeProps();
    renderStep(<CodeStep {...props} />);
    enterCode('012345');

    await vi.waitFor(() =>
      expect(props.onVerified).toHaveBeenCalledWith('012345'),
    );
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
});
