import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError, verifyEmail } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { AlertIcon, SpinnerIcon } from '../../components/icons.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { verifiedState } from '../../lib/verifiedState.ts';
import { useAuth } from './AuthContext.ts';
import { AuthLayout } from './AuthLayout.tsx';
import { linkClass } from './linkClass.ts';
import { ResendButton } from './ResendButton.tsx';
import { classes } from '../../lib/classes.ts';

type State =
  | { kind: 'loading' }
  | { kind: 'badLink' }
  | { kind: 'failed'; code: ClientErrorCode };

const titleClass = 'text-[28px] leading-8.5 font-bold tracking-[-0.015em]';
const textClass = 'text-[15px] leading-5.75 text-muted';

export function VerifyEmailPage() {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => searchParams.get('token'));
  const [state, setState] = useState<State>(
    token ? { kind: 'loading' } : { kind: 'badLink' },
  );
  const started = useRef(false);

  const confirm = useCallback(
    (linkToken: string) => {
      verifyEmail(linkToken)
        .then(({ user }) => {
          setUser(user);
          void navigate('/', { replace: true, state: verifiedState });
        })
        .catch((error: unknown) => {
          const code = error instanceof ApiError ? error.code : 'unknown';
          const badLink =
            code === 'invalid_or_expired_link' || code === 'validation_error';
          setState(badLink ? { kind: 'badLink' } : { kind: 'failed', code });
        });
    },
    [navigate, setUser],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (location.search) void navigate(location.pathname, { replace: true });
    if (token) confirm(token);
  }, [confirm, location, navigate, token]);

  function retry(linkToken: string) {
    setState({ kind: 'loading' });
    confirm(linkToken);
  }

  return (
    <AuthLayout>
      {state.kind === 'loading' && (
        <div role="status" className="flex flex-col items-start gap-4">
          <div
            className={classes(
              'flex size-12 items-center justify-center rounded-[14px]',
              'bg-accent-tint text-accent',
            )}
          >
            <SpinnerIcon className="size-7 animate-spin" />
          </div>
          <div className="flex flex-col gap-2">
            <h1 className={titleClass}>{t('auth.verify.loading')}</h1>
            <p className={textClass}>{t('auth.verify.loadingHint')}</p>
          </div>
        </div>
      )}

      {state.kind === 'failed' && (
        <Failure
          title={t('auth.verify.failedTitle')}
          text={t(errorKey(state.code))}
        >
          <Button onClick={() => token && retry(token)}>
            {t('auth.verify.retry')}
          </Button>
        </Failure>
      )}

      {state.kind === 'badLink' && (
        <Failure
          title={t('auth.verify.errorTitle')}
          text={t('auth.verify.errorText')}
        >
          <NewLinkForm />
        </Failure>
      )}
    </AuthLayout>
  );
}

function Failure({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  const { t } = useI18n();

  return (
    <>
      <div
        className={classes(
          'flex size-12 items-center justify-center rounded-[14px]',
          'bg-danger-surface text-danger',
        )}
      >
        <AlertIcon className="size-6" />
      </div>
      <div role="alert" className="flex flex-col gap-2">
        <h1 className={titleClass}>{title}</h1>
        <p className={textClass}>{text}</p>
      </div>
      {children}
      <div className="flex flex-col items-center gap-2.5 text-sm">
        <Link to="/login" className={linkClass}>
          {t('auth.link.login')}
        </Link>
        <Link to="/" className={linkClass}>
          {t('auth.verify.toDashboard')}
        </Link>
      </div>
    </>
  );
}

function NewLinkForm() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<'sent' | ClientErrorCode | null>(null);
  const wrongEmail = result === 'validation_error';

  return (
    <>
      {result && !wrongEmail && (
        <Alert tone={result === 'sent' ? 'info' : 'error'}>
          {result === 'sent'
            ? t('auth.resend.confirmation')
            : t(errorKey(result))}
        </Alert>
      )}
      <form
        noValidate
        className="flex flex-col gap-3.5"
        onSubmit={(event) => event.preventDefault()}
      >
        <TextField
          label={t('auth.verify.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.field.emailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={wrongEmail ? t('auth.field.invalidEmail') : undefined}
        />
        <ResendButton
          email={email}
          type="submit"
          variant="primary"
          onSent={() => setResult('sent')}
          onFailed={setResult}
        />
      </form>
    </>
  );
}
