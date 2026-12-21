import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';
import { AuthLayout } from './AuthLayout.tsx';
import { CodeStep } from './CodeStep.tsx';
import { EmailStep } from './EmailStep.tsx';
import { GuestPerks } from './GuestPerks.tsx';
import { PasswordStep } from './PasswordStep.tsx';

type Step =
  | { kind: 'email'; email: string }
  | {
      kind: 'code';
      email: string;
      attemptId: string;
      error?: ClientErrorCode;
    }
  | { kind: 'password'; email: string; attemptId: string; code: string };

export function PasswordResetPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ kind: 'email', email: '' });

  return (
    <AuthLayout aside={<GuestPerks />}>
      {step.kind === 'email' && (
        <EmailStep
          flow="reset"
          initialEmail={step.email}
          onSent={(email, attemptId) =>
            setStep({ kind: 'code', email, attemptId })
          }
        />
      )}
      {step.kind === 'code' && (
        <CodeStep
          flow="reset"
          email={step.email}
          attemptId={step.attemptId}
          initialError={step.error}
          onAttemptChange={(attemptId) =>
            setStep({ kind: 'code', email: step.email, attemptId })
          }
          onVerified={(code) =>
            setStep({
              kind: 'password',
              email: step.email,
              attemptId: step.attemptId,
              code,
            })
          }
          onChangeEmail={() => setStep({ kind: 'email', email: step.email })}
        />
      )}
      {step.kind === 'password' && (
        <PasswordStep
          flow="reset"
          email={step.email}
          attemptId={step.attemptId}
          code={step.code}
          onCodeRejected={() =>
            setStep({
              kind: 'code',
              email: step.email,
              attemptId: step.attemptId,
              error: 'invalid_or_expired_code',
            })
          }
          onDone={(user) => {
            setUser(user);
            void navigate('/', { replace: true });
          }}
        />
      )}
    </AuthLayout>
  );
}
