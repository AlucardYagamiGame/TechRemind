import { useState } from 'react';
import { ApiError } from '../../api.ts';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import { useCountdown } from './useCountdown.ts';

const pauseSeconds = 60;

interface ResendButtonProps {
  send: () => Promise<void>;
  onSent: () => void;
  onFailed: (code: ClientErrorCode) => void;
  startPaused?: boolean;
  disabled?: boolean;
}

function formatSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function ResendButton({
  send,
  onSent,
  onFailed,
  startPaused = false,
  disabled = false,
}: ResendButtonProps) {
  const { t } = useI18n();
  const { secondsLeft, start } = useCountdown(
    pauseSeconds,
    startPaused ? pauseSeconds : 0,
  );
  const [sending, setSending] = useState(false);

  async function resend() {
    setSending(true);
    try {
      await send();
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
      variant="secondary"
      disabled={disabled || sending || secondsLeft > 0}
      onClick={() => void resend()}
    >
      {secondsLeft > 0
        ? t('auth.code.resendCountdown', { time })
        : t('auth.code.resend')}
    </Button>
  );
}
