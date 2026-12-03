import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { ApiError, register } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import {
  errorKey,
  fieldErrorKey,
  type ClientErrorCode,
} from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';
import { AuthLayout } from './AuthLayout.tsx';
import { CheckEmail } from './CheckEmail.tsx';
import { linkClass } from './linkClass.ts';
import { ResendNotice } from './ResendNotice.tsx';
import { classes } from '../../lib/classes.ts';

type Notice =
  | { kind: 'error'; code: ClientErrorCode }
  | { kind: 'sendFailed'; email: string };

interface FieldErrors {
  email?: string;
  password?: string;
}

function checkFields(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'invalid_email';
  if (password.length < 8) errors.password = 'too_short';
  else if (password.length > 128) errors.password = 'too_long';
  return errors;
}

export function RegisterPage() {
  const { t, language } = useI18n();
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (user) return <Navigate to="/" replace />;

  if (sentTo) {
    return (
      <AuthLayout>
        <CheckEmail email={sentTo} />
      </AuthLayout>
    );
  }

  async function submit() {
    const address = email.trim();
    const errors = checkFields(address, password);
    setFieldErrors(errors);
    setNotice(null);
    if (errors.email || errors.password) return;

    setPending(true);
    try {
      await register({ email: address, password, language });
      setSentTo(address);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      const code = apiError?.code ?? 'unknown';
      const fields: FieldErrors = {
        email: apiError?.fields?.email,
        password: apiError?.fields?.password,
      };

      if (code === 'email_send_failed')
        setNotice({ kind: 'sendFailed', email: address });
      else if (code === 'validation_error' && (fields.email || fields.password))
        setFieldErrors(fields);
      else setNotice({ kind: 'error', code });
    } finally {
      setPending(false);
    }
  }

  function noticeText(code: ClientErrorCode) {
    if (code !== 'email_taken') return t(errorKey(code));

    const [beforeLink, afterLink] = t('auth.register.emailTaken').split(
      '{link}',
    );
    return (
      <>
        {beforeLink}
        <Link to="/login" className={linkClass}>
          {t('auth.register.emailTakenLink')}
        </Link>
        {afterLink}
      </>
    );
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-8.5 font-bold tracking-[-0.015em]">
          {t('auth.register.title')}
        </h1>
        <p className="text-[15px] leading-5.5 text-muted">
          {t('auth.register.subtitle')}
        </p>
      </div>

      {notice?.kind === 'error' && (
        <Alert tone="error">{noticeText(notice.code)}</Alert>
      )}
      {notice?.kind === 'sendFailed' && (
        <ResendNotice
          email={notice.email}
          message={t('errors.email_send_failed')}
        />
      )}

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label={t('auth.field.email')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.field.emailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={
            fieldErrors.email && t(fieldErrorKey('email', fieldErrors.email))
          }
        />
        <PasswordField
          label={t('auth.field.password')}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint={t('auth.field.passwordHint')}
          error={
            fieldErrors.password &&
            t(fieldErrorKey('password', fieldErrors.password))
          }
        />
        <Button
          type="submit"
          className="mt-1"
          disabled={pending}
          aria-busy={pending}
        >
          {t('auth.register.submit')}
        </Button>
      </form>

      <div
        className={classes(
          'flex flex-col items-center gap-2.5 text-center text-sm',
          'text-muted',
        )}
      >
        <span>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className={linkClass}>
            {t('auth.link.login')}
          </Link>
        </span>
        <span>
          {t('auth.link.practice')}{' '}
          <Link to="/" className={linkClass}>
            {t('auth.link.continueAsGuest')}
          </Link>
        </span>
      </div>
    </AuthLayout>
  );
}
