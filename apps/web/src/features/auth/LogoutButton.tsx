import { useState } from 'react';
import { ApiError } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { LogoutIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';

export function LogoutButton() {
  const { t } = useI18n();
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ClientErrorCode | null>(null);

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
      {error && <Alert tone="error">{t(errorKey(error))}</Alert>}
      <button
        type="button"
        disabled={pending}
        onClick={() => void leave()}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-left text-[15px] disabled:cursor-wait disabled:opacity-50"
      >
        <LogoutIcon className="size-5 flex-none text-muted" />
        {t('auth.login.logout')}
      </button>
    </>
  );
}
