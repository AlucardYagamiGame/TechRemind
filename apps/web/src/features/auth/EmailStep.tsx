import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError, requestCode, type CodeFlow } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import {
  errorKey,
  fieldErrorKey,
  type ClientErrorCode,
} from '../../i18n/errors.ts';
import { linkClass } from './linkClass.ts';
import { TurnstileWidget } from './TurnstileWidget.tsx';

interface EmailStepProps {
  initialEmail: string;
  flow?: CodeFlow;
  onSent: (email: string, attemptId: string) => void;
}

export function EmailStep({
  initialEmail,
  flow = 'register',
  onSent,
}: EmailStepProps) {
  const { t, language } = useI18n();
  const reset = flow === 'reset';
  const [email, setEmail] = useState(initialEmail);
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<ClientErrorCode | null>(null);
  const [token, setToken] = useState<string>();
  const [widgetKey, setWidgetKey] = useState(0);

  async function submit() {
    const address = email.trim();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
    setFieldError(valid ? undefined : 'invalid_email');
    setFailure(null);
    if (!valid) return;

    setPending(true);
    try {
      const { attemptId } = await requestCode(
        { email: address, language, turnstileToken: token },
        flow,
      );
      onSent(address, attemptId);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      if (apiError?.fields?.email) setFieldError(apiError.fields.email);
      else setFailure(apiError?.code ?? 'unknown');
    } finally {
      setPending(false);
      setToken(undefined);
      setWidgetKey((key) => key + 1);
    }
  }

  function failureText(code: ClientErrorCode) {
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
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-8.5 font-bold tracking-[-0.015em]">
          {t(reset ? 'auth.reset.title' : 'auth.register.title')}
        </h1>
        <p className="text-[15px] leading-5.5 text-muted">
          {t(reset ? 'auth.reset.subtitle' : 'auth.register.subtitle')}
        </p>
      </div>

      {failure && <Alert tone="error">{failureText(failure)}</Alert>}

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
          autoFocus={initialEmail !== ''}
          placeholder={t('auth.field.emailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError && t(fieldErrorKey('email', fieldError))}
        />
        <TurnstileWidget key={widgetKey} onToken={setToken} />
        <Button
          type="submit"
          className="mt-1"
          disabled={pending || !token}
          aria-busy={pending}
        >
          {t('auth.register.sendCode')}
        </Button>
      </form>

      <div
        className="
          flex flex-col items-center gap-2.5 text-center text-sm text-muted
        "
      >
        <span>
          {t(reset ? 'auth.reset.remembered' : 'auth.register.haveAccount')}{' '}
          <Link to="/login" className={linkClass}>
            {t('auth.link.login')}
          </Link>
        </span>
        {!reset && (
          <span>
            {t('auth.link.practice')}{' '}
            <Link to="/" className={linkClass}>
              {t('auth.link.continueAsGuest')}
            </Link>
          </span>
        )}
      </div>
    </>
  );
}
