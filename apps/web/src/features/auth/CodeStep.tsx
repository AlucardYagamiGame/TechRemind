import { useState } from 'react';
import { ApiError, checkCode, requestCode, type CodeFlow } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { linkClass } from './linkClass.ts';
import { ResendButton } from './ResendButton.tsx';
import { StepHeading } from './StepHeading.tsx';
import { TurnstileWidget } from './TurnstileWidget.tsx';

interface CodeStepProps {
  email: string;
  attemptId: string;
  initialError?: ClientErrorCode;
  flow?: CodeFlow;
  onAttemptChange: (attemptId: string) => void;
  onVerified: (code: string) => void;
  onChangeEmail: () => void;
}

export function CodeStep({
  email,
  attemptId,
  initialError,
  flow = 'register',
  onAttemptChange,
  onVerified,
  onChangeEmail,
}: CodeStepProps) {
  const { t, language } = useI18n();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [wrongFormat, setWrongFormat] = useState(false);
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(
    initialError ?? null,
  );
  const [token, setToken] = useState<string>();
  const [widgetKey, setWidgetKey] = useState(0);
  const [beforeEmail, afterEmail] = t('auth.code.text').split('{email}');

  async function submit() {
    const entered = code.trim();
    const valid = /^\d{6}$/.test(entered);
    setWrongFormat(!valid);
    setResult(null);
    if (!valid) return;

    setPending(true);
    try {
      await checkCode({ attemptId, code: entered }, flow);
      onVerified(entered);
    } catch (error) {
      setResult(error instanceof ApiError ? error.code : 'unknown');
    } finally {
      setPending(false);
    }
  }

  async function resend() {
    try {
      const next = await requestCode(
        { email, language, attemptId, turnstileToken: token },
        flow,
      );
      onAttemptChange(next.attemptId);
      setCode('');
    } finally {
      setToken(undefined);
      setWidgetKey((key) => key + 1);
    }
  }

  return (
    <>
      <StepHeading title={t('auth.code.title')}>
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
        <p className="text-sm leading-5.25 text-muted">
          {t('auth.code.spamHint')}
        </p>
      </StepHeading>

      {result && (
        <Alert tone={result === 'sent' ? 'info' : 'error'}>
          {result === 'sent' ? t('auth.code.resent') : t(errorKey(result))}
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
        <TextField
          label={t('auth.code.label')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={wrongFormat ? t('auth.code.format') : undefined}
        />
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t('auth.code.submit')}
        </Button>
      </form>

      <TurnstileWidget key={widgetKey} onToken={setToken} />

      <ResendButton
        startPaused={!initialError}
        disabled={!token}
        send={resend}
        onSent={() => setResult('sent')}
        onFailed={setResult}
      />

      <button
        type="button"
        onClick={onChangeEmail}
        className={`
          cursor-pointer self-center text-sm
          ${linkClass}
        `}
      >
        {t('auth.code.changeEmail')}
      </button>
    </>
  );
}
