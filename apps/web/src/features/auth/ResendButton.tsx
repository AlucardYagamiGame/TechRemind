import { useState } from 'react';
import { ApiError, resendVerification } from '../../api.ts';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { useCountdown } from './useCountdown.ts';

const pauseSeconds = 60;

interface ResendButtonProps {
  email: string;
  onSent: () => void;
  onFailed: (code: ClientErrorCode) => void;
  variant?: 'danger' | 'secondary' | 'primary';
  type?: 'button' | 'submit';
  startPaused?: boolean;
  send?: () => Promise<void>;
  labelKey?: MessageKey;
  countdownKey?: MessageKey;
}

function formatSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function ResendButton({
  email,
  onSent,
  onFailed,
  variant = 'danger',
  type = 'button',
  startPaused = false,
  send,
  labelKey = 'auth.resend.button',
  countdownKey = 'auth.resend.countdown',
}: ResendButtonProps) {
  const { t, language } = useI18n();
  const { secondsLeft, start } = useCountdown(
    pauseSeconds,
    startPaused ? pauseSeconds : 0,
  );
  const [sending, setSending] = useState(false);

  async function resend() {
    setSending(true);
    try {
      await (send ? send() : resendVerification({ email, language }));
      start();
      onSent();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined;
      if (apiError?.retryAfterSeconds) start(apiError.retryAfterSeconds);
      onFailed(apiError?.code ?? 'unknown');
    } finally {
      setSending(false);
    }
  }

  const time =
    secondsLeft < 100
      ? t('time.seconds', { seconds: secondsLeft })
      : formatSeconds(secondsLeft);

  return (
    <Button
      type={type}
      variant={variant}
      disabled={sending || secondsLeft > 0}
      onClick={() => void resend()}
    >
      {secondsLeft > 0 ? t(countdownKey, { time }) : t(labelKey)}
    </Button>
  );
}
