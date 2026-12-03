import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { ApiError, login } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';
import { AuthLayout } from './AuthLayout.tsx';
import { linkClass } from './linkClass.ts';
import { ResendNotice } from './ResendNotice.tsx';
import { classes } from '../../lib/classes.ts';

type Notice =
  | { kind: 'error'; code: ClientErrorCode }
  | { kind: 'unverified'; email: string };

export function LoginPage() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  if (user) return <Navigate to="/" replace />;

  async function submit() {
    if (!email.trim() || !password) {
      setNotice({ kind: 'error', code: 'invalid_credentials' });
      return;
    }

    setPending(true);
    setNotice(null);
    try {
      const response = await login({ email, password });
      setUser(response.user);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'unknown';
      if (code === 'email_not_verified') {
        setNotice({ kind: 'unverified', email });
      } else {
        setNotice({
          kind: 'error',
          code: code === 'validation_error' ? 'invalid_credentials' : code,
        });
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-8.5 font-bold tracking-[-0.015em]">
          {t('auth.login.title')}
        </h1>
        <p className="text-[15px] leading-5.5 text-muted">
          {t('auth.login.subtitle')}
        </p>
      </div>

      {notice?.kind === 'error' && (
        <Alert tone="error">{t(errorKey(notice.code))}</Alert>
      )}
      {notice?.kind === 'unverified' && (
        <ResendNotice
          email={notice.email}
          message={t('auth.login.emailNotVerified')}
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
        />
        <PasswordField
          label={t('auth.field.password')}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button
          type="submit"
          className="mt-1"
          disabled={pending}
          aria-busy={pending}
        >
          {t('auth.login.submit')}
        </Button>
      </form>

      <div
        className={classes(
          'flex flex-col items-center gap-2.5 text-center text-sm',
          'text-muted',
        )}
      >
        <span>
          {t('auth.login.noAccount')}{' '}
          <Link to="/register" className={linkClass}>
            {t('auth.link.createAccount')}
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
