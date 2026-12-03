import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppHeader } from '../../components/AppHeader.tsx';
import { UserIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { useAuth } from './AuthContext.ts';

export function AccountShell({ children, fixedNav = false }: { children: ReactNode; fixedNav?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const menuId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const viewer = user?.email ?? 'guest';
  const open = openFor === viewer;
  const pinned = fixedNav && user;
  const close = () => setOpenFor(null);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    close();
    openerRef.current?.focus();
  }

  return (
    <div className="flex min-h-screen flex-col" onKeyDown={closeOnEscape}>
      <AppHeader hideLanguageOnSmall>
        {!user && (
          <>
            <Link
              to="/login"
              className="hidden min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-sm font-medium min-[600px]:flex"
            >
              {t('auth.link.login')}
            </Link>
            <Link
              to="/register"
              className="hidden min-h-10 items-center rounded-[10px] bg-accent-strong px-4 text-sm font-semibold text-white min-[600px]:flex"
            >
              {t('auth.link.createAccount')}
            </Link>
          </>
        )}
        <button
          ref={openerRef}
          type="button"
          aria-label={t(user ? 'account.menu' : 'account.guestMenu')}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpenFor(open ? null : viewer)}
          className={`flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-2 bg-accent-tint text-sm font-bold text-accent ${open ? 'border-accent' : 'border-transparent'} ${user ? '' : 'min-[600px]:hidden'} ${pinned ? 'min-[1024px]:hidden' : ''}`}
        >
          {user ? user.email.charAt(0).toUpperCase() : <UserIcon className="size-5.5" />}
        </button>
        {pinned && (
          <Link
            to="/profile"
            aria-label={t('account.openProfile')}
            className="hidden size-11 flex-none items-center justify-center rounded-full bg-accent-tint text-sm font-bold text-accent min-[1024px]:flex"
          >
            {user.email.charAt(0).toUpperCase()}
          </Link>
        )}
      </AppHeader>

      <div className="flex flex-1">
        <AccountMenu id={menuId} open={open} fixed={fixedNav} user={user} onNavigate={close} />
        <div className={`flex min-w-0 flex-1 flex-col ${open ? 'max-[600px]:hidden' : ''}`}>{children}</div>
      </div>
    </div>
  );
}
