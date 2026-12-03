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
  userOpen: `
    grid-cols-[minmax(0,1fr)_0]
    min-[600px]:grid-cols-[var(--side-panel)_minmax(0,1fr)]
  `,
  guestOpen: `
      grid-cols-[minmax(0,1fr)_0]
      min-[600px]:grid-cols-[0_minmax(0,1fr)]
    `,
};

const menuButtonClass = `
  flex size-11 flex-none cursor-pointer items-center justify-center rounded-full
  border-2 bg-accent-tint text-sm font-bold text-accent
`;

interface AccountShellProps {
  children: ReactNode;
  fitScreen?: boolean;
}

export function AccountShell({
  children,
  fitScreen = false,
}: AccountShellProps) {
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
    `
      grid flex-1 transition-[grid-template-columns] duration-250
      motion-reduce:transition-none
    `,
    isMenuOpen ? openColumns : columns.closed,
    fitScreen ? 'fit-screen:min-h-0 fit-screen:grid-rows-[minmax(0,1fr)]' : '',
  );
  const contentClass = classes(
    'col-start-2 row-start-1 flex min-w-0 flex-col',
    isMenuOpen ? 'max-[600px]:hidden' : '',
    fitScreen ? 'fit-screen:min-h-0' : '',
  );

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !isMenuOpen) return;
    closeMenu();
    menuButtonRef.current?.focus();
  }

  return (
    <div
      className={classes(
        'flex min-h-screen flex-col',
        fitScreen ? 'fit-screen:h-dvh fit-screen:min-h-0' : '',
      )}
      onKeyDown={closeOnEscape}
    >
      <AppHeader hideLanguageOnSmall>
        {!user && (
          <>
            <Link
              to="/login"
              className="
                hidden min-h-10 items-center rounded-[10px] border border-line
                bg-surface px-4 text-sm font-medium
                min-[600px]:flex
              "
            >
              {t('auth.link.login')}
            </Link>
            <Link
              to="/register"
              className="
                hidden min-h-10 items-center rounded-[10px] bg-accent-strong
                px-4 text-sm font-semibold text-white
                min-[600px]:flex
              "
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
            user ? '' : 'min-[600px]:hidden',
          )}
        >
          {user ? (
            user.email.charAt(0).toUpperCase()
          ) : (
            <UserIcon className="size-5.5" />
          )}
        </button>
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
