import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/Alert.tsx';
import { MailIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { linkClass } from './linkClass.ts';
import { ResendButton } from './ResendButton.tsx';
import { classes } from '../../lib/classes.ts';

export function CheckEmail({ email }: { email: string }) {
  const { t } = useI18n();
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [beforeEmail, afterEmail] = t('auth.checkEmail.text').split('{email}');

  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <>
      <div
        className={classes(
          'flex size-12 items-center justify-center rounded-[14px]',
          'bg-accent-tint text-accent',
        )}
      >
        <MailIcon className="size-6" />
      </div>

      <div className="flex flex-col gap-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className={classes(
            'text-[28px] leading-8.5 font-bold tracking-[-0.015em]',
            'outline-hidden',
          )}
        >
          {t('auth.checkEmail.title')}
        </h1>
        <p className="text-[15px] leading-5.75 wrap-break-word text-muted">
          {beforeEmail}
          <b className="font-semibold text-ink">{email}</b>
          {afterEmail}
        </p>
        <p className="text-sm leading-5.25 text-muted">
          {t('auth.checkEmail.spamHint')}
        </p>
      </div>

      {result && (
        <Alert tone={result === 'sent' ? 'info' : 'error'}>
          {result === 'sent'
            ? t('auth.resend.confirmation')
            : t(errorKey(result))}
        </Alert>
      )}
      <ResendButton
        email={email}
        variant="secondary"
        startPaused
        onSent={() => setResult('sent')}
        onFailed={setResult}
      />

      <Link to="/login" className={`self-center text-sm ${linkClass}`}>
        {t('auth.checkEmail.backToLogin')}
      </Link>
    </>
  );
}
