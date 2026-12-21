import { useState } from 'react';
import { Link } from 'react-router';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { ApiError, completeRegistration, type CodeFlow } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import {
  errorKey,
  fieldErrorKey,
  type ClientErrorCode,
} from '../../i18n/errors.ts';
import { linkClass } from './linkClass.ts';
import { StepHeading } from './StepHeading.tsx';

interface PasswordStepProps {
  email: string;
  attemptId: string;
  code: string;
  flow?: CodeFlow;
  onCodeRejected: () => void;
  onDone: (user: PublicUser) => void;
}

function checkPassword(password: string): string | undefined {
  if (password.length < 8) return 'too_short';
  if (password.length > 128) return 'too_long';
  return undefined;
}

export function PasswordStep({
  email,
  attemptId,
  code,
  flow = 'register',
  onCodeRejected,
  onDone,
}: PasswordStepProps) {
  const { t } = useI18n();
  const reset = flow === 'reset';
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<ClientErrorCode | null>(null);
  const [beforeEmail, afterEmail] = t('auth.password.text').split('{email}');

  async function submit() {
    const invalid = checkPassword(password);
    setFieldError(invalid);
    setFailure(null);
    if (invalid) return;

    setPending(true);
    try {
      const { user } = await completeRegistration(
        { attemptId, code, password },
        flow,
      );
      onDone(user);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      if (apiError?.code === 'invalid_or_expired_code') onCodeRejected();
      else if (apiError?.fields?.password)
        setFieldError(apiError.fields.password);
      else setFailure(apiError?.code ?? 'unknown');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <StepHeading
        title={t(reset ? 'auth.reset.passwordTitle' : 'auth.password.title')}
      >
        <p className="text-[15px] leading-5.75 wrap-break-word text-muted">
          {beforeEmail}
          <b
            className="
              inline-block max-w-full truncate align-bottom font-semibold
              text-ink
            "
            title={email}
          >
            {email}
          </b>
          {afterEmail}
        </p>
      </StepHeading>

      {failure && (
        <Alert tone="error">
          {t(errorKey(failure))}
          {failure === 'email_taken' && (
            <>
              {' '}
              <Link to="/login" className={linkClass}>
                {t('auth.register.emailTakenLink')}
              </Link>
            </>
          )}
        </Alert>
      )}

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <PasswordField
          label={t('auth.field.password')}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint={t('auth.field.passwordHint')}
          error={fieldError && t(fieldErrorKey('password', fieldError))}
        />
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t(reset ? 'auth.reset.passwordSubmit' : 'auth.password.submit')}
        </Button>
      </form>
    </>
  );
}
