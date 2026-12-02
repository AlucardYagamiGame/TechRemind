// An error message with "Resend email" inside it. After a resend the message tells how it went.
import { useState } from 'react';
import { Alert } from '../../components/Alert.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { ResendButton } from './ResendButton.tsx';

export function ResendNotice({ email, message }: { email: string; message: string }) {
  const { t } = useI18n();
  // What happened to the last "Resend email", null before the first one.
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(null);

  let text = message;
  if (result === 'sent') text = t('auth.resend.confirmation');
  else if (result) text = t(errorKey(result));

  return (
    <Alert
      tone={result === 'sent' ? 'info' : 'error'}
      action={<ResendButton email={email} onSent={() => setResult('sent')} onFailed={setResult} />}
    >
      {text}
    </Alert>
  );
}
