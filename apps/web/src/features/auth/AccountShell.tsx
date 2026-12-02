import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppHeader } from '../../components/AppHeader.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { useAuth } from './AuthContext.ts';

export function AccountShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  if (menuOpen && !user) setMenuOpen(false);
  const open = menuOpen && user !== null;

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    setMenuOpen(false);
    openerRef.current?.focus();
  }

  return (
    <div className="flex min-h-screen flex-col" onKeyDown={closeOnEscape}>
      <AppHeader hideLanguageOnSmall={user !== null}>
        {user ? (
          <button
            ref={openerRef}
            type="button"
            aria-label={t('account.menu')}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setMenuOpen(!open)}
            className={`size-11 flex-none cursor-pointer rounded-full border-2 bg-accent-tint text-sm font-bold text-accent ${open ? 'border-accent' : 'border-transparent'}`}
          >
            {user.email.charAt(0).toUpperCase()}
          </button>
        ) : (
          <>
            <Link
              to="/login"
              className="flex min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-sm font-medium"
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
      </AppHeader>

      <div className="flex flex-1">
        {user && <AccountMenu id={menuId} open={open} user={user} onNavigate={() => setMenuOpen(false)} />}
        <div className={`flex min-w-0 flex-1 flex-col ${open ? 'max-[600px]:hidden' : ''}`}>{children}</div>
      </div>
    </div>
  );
}
