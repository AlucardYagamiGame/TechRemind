// "Resend email" with a pause after it. The pause is a convenience: the server enforces the limits.
import { useState } from 'react';
import { ApiError, resendVerification } from '../../api.ts';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import { useCountdown } from './useCountdown.ts';

const pauseSeconds = 60;

interface ResendButtonProps {
  email: string;
  // The screen shows the message: the button only reports what happened.
  onSent: () => void;
  onFailed: (code: ClientErrorCode) => void;
  // danger: inside an error message. secondary: on its own.
  variant?: 'danger' | 'secondary';
  // An email has just been sent, so the pause is already running.
  startPaused?: boolean;
}

// "42 s", and "14:05" for the long waits the server can ask for.
function formatSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function ResendButton({ email, onSent, onFailed, variant = 'danger', startPaused = false }: ResendButtonProps) {
  const { t, language } = useI18n();
  const { secondsLeft, start } = useCountdown(pauseSeconds, startPaused ? pauseSeconds : 0);
  const [sending, setSending] = useState(false);

  async function resend() {
    setSending(true);
    try {
      await resendVerification({ email, language });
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

  const time = secondsLeft < 100 ? t('time.seconds', { seconds: secondsLeft }) : formatSeconds(secondsLeft);

  return (
    <Button variant={variant} disabled={sending || secondsLeft > 0} onClick={() => void resend()}>
      {secondsLeft > 0 ? t('auth.resend.countdown', { time }) : t('auth.resend.button')}
    </Button>
  );
}
