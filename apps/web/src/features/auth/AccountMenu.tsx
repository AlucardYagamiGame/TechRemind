import { useState } from 'react';
import { NavLink } from 'react-router';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { ApiError } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { DashboardIcon, LogoutIcon } from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { useAuth } from './AuthContext.ts';

interface AccountMenuProps {
  id: string;
  open: boolean;
  user: PublicUser;
  onNavigate: () => void;
}

export function AccountMenu({ id, open, user, onNavigate }: AccountMenuProps) {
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
    <aside
      id={id}
      aria-label={t('account.menuLabel')}
      className={`flex-none overflow-clip border-line bg-surface transition-[width,visibility] duration-250 motion-reduce:transition-none ${open ? 'visible w-full border-r min-[600px]:w-68' : 'invisible w-0'}`}
    >
      <div className="sticky top-0 flex h-[calc(100dvh-4rem)] w-full flex-col overflow-y-auto min-[600px]:w-68">
        <div className="flex items-center gap-3 px-4 pt-5 pb-4">
          <div aria-hidden="true" className="flex size-13 flex-none items-center justify-center rounded-full bg-accent-tint text-[17px] font-bold text-accent">
            {user.email.charAt(0).toUpperCase()}
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span className="max-w-full text-[15px] font-semibold break-all">{user.email}</span>
            {user.role === 'admin' ? (
              <span className="rounded-md bg-accent-tint px-2 py-0.5 text-xs font-semibold text-accent">{t('account.admin')}</span>
            ) : (
              <span className="text-[13px] text-muted">{t('account.subtitle')}</span>
            )}
          </div>
        </div>

        <nav aria-label={t('account.nav')} className="flex flex-col gap-1 px-2.5 py-1">
          <NavLink
            to="/"
            end
            onClick={onNavigate}
            className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent"
          >
            <DashboardIcon className="size-5 flex-none" />
            {t('account.dashboard')}
          </NavLink>
        </nav>

        <div className="mt-3 flex flex-col gap-2 border-t border-line px-4 pt-4 pb-3 min-[600px]:hidden">
          <span className="text-xs font-semibold text-muted">{t('account.language')}</span>
          <LanguageToggle fullNames />
        </div>

        <div className="mt-auto flex flex-col gap-2 border-t border-line p-2.5">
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
        </div>
      </div>
    </aside>
  );
}
