import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider.tsx';
import { Alert } from './Alert.tsx';
import { AppFooter } from './AppFooter.tsx';
import { Button } from './Button.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';
import { PasswordField } from './PasswordField.tsx';
import { TextField } from './TextField.tsx';

const renderInEnglish = (ui: ReactNode) =>
  render(<I18nProvider>{ui}</I18nProvider>);

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Button', () => {
  it('does not submit a form unless asked to', () => {
    render(<Button>Press</Button>);
    expect(screen.getByRole('button', { name: 'Press' })).toHaveAttribute(
      'type',
      'button',
    );
  });
});

describe('Alert', () => {
  it('announces an error at once and an info message politely, without the action', () => {
    render(
      <>
        <Alert tone="error">Broken</Alert>
        <Alert tone="info" action={<button>Again</button>}>
          Sent
        </Alert>
      </>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Broken');
    expect(screen.getByRole('status')).toHaveTextContent(/^Sent$/);
    expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
  });
});

describe('TextField', () => {
  it('links the label and the error to the input', () => {
    render(<TextField label="Email" hint="Hint" error="Wrong email" />);

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Wrong email');
    expect(screen.queryByText('Hint')).not.toBeInTheDocument();
  });
});

describe('PasswordField', () => {
  it('shows and hides the password', () => {
    renderInEnglish(<PasswordField label="Password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });
});

describe('LanguageToggle', () => {
  it('marks the current language and switches it', () => {
    renderInEnglish(<LanguageToggle />);
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'UK' }));

    expect(screen.getByRole('button', { name: 'UK' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('group', { name: 'Мова інтерфейсу' }),
    ).toBeInTheDocument();
  });
});

describe('AppFooter', () => {
  it('links to the work email', () => {
    renderInEnglish(<AppFooter />);

    expect(
      screen.getByRole('link', { name: 'tech-remind@ukr.net' }),
    ).toHaveAttribute('href', 'mailto:tech-remind@ukr.net');
  });
});
