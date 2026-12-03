import { useLocation, useNavigate } from 'react-router';
import { useI18n } from '../hooks/useI18n.ts';
import { isJustVerified } from '../lib/verifiedState.ts';
import { CheckIcon, CloseIcon } from './icons.tsx';
import { classes } from '../lib/classes.ts';

export function VerifiedBanner() {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isJustVerified(location.state)) return null;

  return (
    <div
      className={classes(
        'flex items-center gap-2.5 rounded-[10px] border',
        'border-success-line bg-success-surface py-2 pr-2 pl-3.5 text-ink',
      )}
    >
      <CheckIcon className="size-4.5 flex-none text-success" />
      <p role="status" className="flex-1 text-sm leading-5">
        {t('auth.verify.success')}
      </p>
      <button
        type="button"
        aria-label={t('auth.verify.dismiss')}
        onClick={() =>
          void navigate(location.pathname, { replace: true, state: null })
        }
        className={classes(
          'flex size-9 flex-none cursor-pointer items-center justify-center',
          'rounded-md text-muted',
        )}
      >
        <CloseIcon className="size-3.5" />
      </button>
    </div>
  );
}
