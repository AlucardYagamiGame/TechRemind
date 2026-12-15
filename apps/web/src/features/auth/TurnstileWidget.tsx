import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { loadTurnstile, turnstileSiteKey } from './turnstile.ts';

interface TurnstileWidgetProps {
  onToken: (token: string | undefined) => void;
}

export function TurnstileWidget({ onToken }: TurnstileWidgetProps) {
  const { t, language } = useI18n();
  const container = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const siteKey = turnstileSiteKey();

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const element = container.current;
    if (!element || !siteKey) return;
    let cancelled = false;
    let widgetId: string | undefined;

    loadTurnstile().then(
      (api) => {
        if (cancelled) return;
        widgetId = api.render(element, {
          sitekey: siteKey,
          language,
          callback: (token) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(undefined),
          'error-callback': () => onTokenRef.current(undefined),
        });
      },
      () => {
        if (!cancelled) setLoadFailed(true);
      },
    );

    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile?.remove(widgetId);
      onTokenRef.current(undefined);
    };
  }, [siteKey, language, loadAttempt]);

  if (!siteKey) {
    return <Alert tone="error">{t('auth.human.notConfigured')}</Alert>;
  }

  if (loadFailed) {
    return (
      <div className="flex flex-col gap-2">
        <Alert tone="error">{t('auth.human.loadFailed')}</Alert>
        <Button
          variant="secondary"
          onClick={() => {
            setLoadFailed(false);
            setLoadAttempt((attempt) => attempt + 1);
          }}
        >
          {t('auth.human.retry')}
        </Button>
      </div>
    );
  }

  return (
    <div
      ref={container}
      role="group"
      aria-label={t('auth.human.label')}
      className="min-h-16.25"
    />
  );
}
