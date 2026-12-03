import { Link, NavLink } from 'react-router';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { DashboardIcon, UserIcon } from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { LogoutButton } from './LogoutButton.tsx';

interface AccountMenuProps {
  id: string;
  open: boolean;
  fixed: boolean;
  user: PublicUser | null;
  onNavigate: () => void;
}

export function AccountMenu({ id, open, fixed, user, onNavigate }: AccountMenuProps) {
  const { t } = useI18n();
  const name = user ? user.email : t('account.guest');
  const pinned = fixed && user;
  const linkStyle =
    'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent';

  return (
    <aside
      id={id}
      aria-label={t('account.menuLabel')}
      className={`flex-none overflow-clip border-line bg-surface transition-[width,visibility] duration-250 motion-reduce:transition-none ${open ? 'visible w-full border-r min-[600px]:w-68' : 'invisible w-0'} ${user ? '' : 'min-[600px]:hidden'} ${pinned ? 'min-[1024px]:visible min-[1024px]:w-65 min-[1024px]:border-r' : ''}`}
    >
      <div className={`sticky top-0 flex h-[calc(100dvh-4rem)] w-full flex-col overflow-y-auto min-[600px]:w-68 ${pinned ? 'min-[1024px]:w-65' : ''}`}>
        <div className="flex items-center gap-3 px-4 pt-5 pb-4">
          <div aria-hidden="true" className="flex size-13 flex-none items-center justify-center rounded-full bg-accent-tint text-[17px] font-bold text-accent">
            {name.charAt(0).toUpperCase()}
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span className="max-w-full text-[15px] font-semibold break-all">{name}</span>
            {user?.role === 'admin' ? (
              <span className="rounded-md bg-accent-tint px-2 py-0.5 text-xs font-semibold text-accent">{t('account.admin')}</span>
            ) : (
              <span className="text-[13px] text-muted">{t(user ? 'account.subtitle' : 'account.guestSubtitle')}</span>
            )}
          </div>
        </div>

        <nav aria-label={t('account.nav')} className="flex flex-col gap-1 px-2.5 py-1">
          <NavLink to="/" end onClick={onNavigate} className={linkStyle}>
            <DashboardIcon className="size-5 flex-none" />
            {t('account.dashboard')}
          </NavLink>
          {user && (
            <NavLink to="/profile" onClick={onNavigate} className={linkStyle}>
              <UserIcon className="size-5 flex-none" />
              {t('account.profile')}
            </NavLink>
          )}
        </nav>

        <div className="mt-3 flex flex-col gap-2 border-t border-line px-4 pt-4 pb-3 min-[600px]:hidden">
          <span className="text-xs font-semibold text-muted">{t('account.language')}</span>
          <LanguageToggle fullNames />
        </div>

        <div className="mt-auto flex flex-col gap-2 border-t border-line p-2.5">
          {user ? (
            <LogoutButton />
          ) : (
            <>
              <Link
                to="/login"
                className="flex min-h-11 items-center justify-center rounded-[10px] border border-line bg-field text-[15px] font-medium"
              >
                {t('auth.link.login')}
              </Link>
              <Link
                to="/register"
                className="flex min-h-11 items-center justify-center rounded-[10px] bg-accent-strong text-[15px] font-semibold text-white"
              >
                {t('auth.link.createAccount')}
              </Link>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
