import { useId, useRef, useState } from 'react';
import { ApiError } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { LogoutIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';
import { classes } from '../../lib/classes.ts';

const menuStyle = `
  flex w-full items-center gap-3 rounded-[10px] px-3 text-left
  max-[600px]:min-h-14 max-[600px]:gap-4 max-[600px]:text-lg
  max-[600px]:font-medium max-[600px]:[&_svg]:size-6
`;

export function LogoutButton({
  className = menuStyle,
}: {
  className?: string;
}) {
  const { t } = useI18n();
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ClientErrorCode | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();

  async function leave() {
    setPending(true);
    setError(null);
    try {
      await logout();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.code : 'unknown');
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          dialogRef.current?.showModal();
        }}
        className={classes('min-h-11 cursor-pointer text-[15px]', className)}
      >
        <LogoutIcon className="size-5 flex-none text-muted" />
        {t('auth.login.logout')}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={textId}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.stopPropagation();
        }}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
        className="
          m-auto w-[calc(100%-2rem)] max-w-sm rounded-card border border-line
          bg-panel p-6 text-left text-ink
          shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]
          backdrop:bg-black/70 backdrop:backdrop-blur-sm
        "
      >
        <div className="flex flex-col gap-4">
          <h2 id={titleId} className="text-xl font-bold">
            {t('auth.logout.title')}
          </h2>
          <p id={textId} className="text-sm text-muted">
            {t('profile.logoutText')}
          </p>
          {error && <Alert tone="error">{t(errorKey(error))}</Alert>}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => dialogRef.current?.close()}
            >
              {t('auth.logout.cancel')}
            </Button>
            <Button disabled={pending} onClick={() => void leave()}>
              {t('auth.login.logout')}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
