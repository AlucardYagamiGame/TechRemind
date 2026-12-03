import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { AppHeader } from '../../components/AppHeader.tsx';
import { UserIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { useAuth } from './AuthContext.ts';
import { classes } from '../../lib/classes.ts';

const columns = {
  closed: 'grid-cols-[0_minmax(0,1fr)]',
  userOpen: classes(
    'grid-cols-[minmax(0,1fr)_0]',
    'min-[600px]:grid-cols-[var(--side-panel)_minmax(0,1fr)]',
  ),
  guestOpen: classes(
    'grid-cols-[minmax(0,1fr)_0]',
    'min-[600px]:grid-cols-[0_minmax(0,1fr)]',
  ),
  userPinned: 'min-[1024px]:grid-cols-[var(--side-panel)_minmax(0,1fr)]',
};

const menuButtonClass = classes(
  'flex size-11 flex-none cursor-pointer items-center',
  'justify-center',
  'rounded-full border-2 bg-accent-tint text-sm font-bold',
  'text-accent',
);

const profileLinkClass = classes(
  'hidden size-11 flex-none items-center justify-center',
  'min-[1024px]:flex',
  'rounded-full bg-accent-tint text-sm font-bold text-accent',
);

export function AccountShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null);
  const menuId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const viewer = user?.email ?? 'guest';
  const isMenuOpen = menuOpenFor === viewer;
  const closeMenu = () => setMenuOpenFor(null);
  const openColumns = user ? columns.userOpen : columns.guestOpen;
  const layoutClass = classes(
    'grid flex-1 transition-[grid-template-columns] duration-250',
    'motion-reduce:transition-none',
    isMenuOpen ? openColumns : columns.closed,
    user ? columns.userPinned : '',
  );
  const contentClass = classes(
    'col-start-2 row-start-1 flex min-w-0 flex-col',
    isMenuOpen ? 'max-[600px]:hidden' : '',
  );

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !isMenuOpen) return;
    closeMenu();
    menuButtonRef.current?.focus();
  }

  return (
    <div className="flex min-h-screen flex-col" onKeyDown={closeOnEscape}>
      <AppHeader hideLanguageOnSmall>
        {!user && (
          <>
            <Link
              to="/login"
              className={classes(
                'hidden min-h-10 items-center rounded-[10px] border border-line',
                'bg-surface px-4 text-sm font-medium min-[600px]:flex',
              )}
            >
              {t('auth.link.login')}
            </Link>
            <Link
              to="/register"
              className={classes(
                'hidden min-h-10 items-center rounded-[10px] bg-accent-strong',
                'px-4 text-sm font-semibold text-white min-[600px]:flex',
              )}
            >
              {t('auth.link.createAccount')}
            </Link>
          </>
        )}
        <button
          ref={menuButtonRef}
          type="button"
          aria-label={t(user ? 'account.menu' : 'account.guestMenu')}
          aria-expanded={isMenuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpenFor(isMenuOpen ? null : viewer)}
          className={classes(
            menuButtonClass,
            isMenuOpen ? 'border-accent' : 'border-transparent',
            user ? 'min-[1024px]:hidden' : 'min-[600px]:hidden',
          )}
        >
          {user ? (
            user.email.charAt(0).toUpperCase()
          ) : (
            <UserIcon className="size-5.5" />
          )}
        </button>
        {user && (
          <Link
            to="/profile"
            aria-label={t('account.openProfile')}
            className={profileLinkClass}
          >
            {user.email.charAt(0).toUpperCase()}
          </Link>
        )}
      </AppHeader>

      <div className={layoutClass}>
        <AccountMenu
          id={menuId}
          open={isMenuOpen}
          user={user}
          onNavigate={closeMenu}
        />
        <div className={contentClass}>{children}</div>
      </div>
    </div>
  );
}
