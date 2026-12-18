import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppHeader } from '../../components/AppHeader.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { Avatar } from './Avatar.tsx';
import { MenuToggle } from './MenuToggle.tsx';
import { useAuth } from './AuthContext.ts';
import { classes } from '../../lib/classes.ts';
import { primaryHoverClass } from '../../lib/primaryHoverClass.ts';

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

const phoneScreen = '(max-width: 599.98px)';
const toggleScreen = '(max-width: 1023.98px)';

const menuButtonClass = `
  flex size-11 flex-none cursor-pointer items-center justify-center rounded-full
  border-3 bg-accent-tint text-sm font-bold text-accent
  focus-visible:outline-action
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
  const { user, menuOpenFor, setMenuOpenFor } = useAuth();
  const menuId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const viewer = user?.email ?? 'guest';
  const isMenuOpen = menuOpenFor === viewer;
  const closeMenu = () => setMenuOpenFor(null);
  const toggleMenu = () => setMenuOpenFor(isMenuOpen ? null : viewer);
  const closeMenuOnPhone = () => {
    if (window.matchMedia?.(phoneScreen).matches) closeMenu();
  };
  const openColumns = user ? columns.userOpen : columns.guestOpen;
  const layoutClass = classes(
    'group grid flex-1',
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
    const onToggle = user && window.matchMedia?.(toggleScreen).matches;
    const onPhone = window.matchMedia?.(phoneScreen).matches;
    (onToggle || onPhone ? burgerRef : menuButtonRef).current?.focus();
  }

  return (
    <div
      className={classes(
        'flex min-h-screen flex-col',
        fitScreen ? 'fit-screen:h-dvh fit-screen:min-h-0' : '',
      )}
      onKeyDown={closeOnEscape}
    >
      <AppHeader
        languageClass={user ? 'max-[1023px]:hidden' : 'max-[599px]:hidden'}
      >
        {!user && (
          <>
            <Link
              to="/login"
              className="
                hidden min-h-10 items-center rounded-full bg-raised px-4.5
                text-[11.5px] font-semibold tracking-[0.06em] uppercase
                transition-colors duration-300 ease-out
                hover:text-accent
                min-[600px]:flex
              "
            >
              {t('auth.link.login')}
            </Link>
            <Link
              to="/register"
              className={`
                hidden min-h-10 items-center rounded-full px-4.5 text-[11.5px]
                font-semibold tracking-[0.06em] uppercase
                transition-[background-position] duration-300 ease-out
                min-[600px]:flex
                ${primaryHoverClass}
              `}
            >
              {t('auth.link.createAccount')}
            </Link>
          </>
        )}
        <MenuToggle
          buttonRef={burgerRef}
          open={isMenuOpen}
          label={t(user ? 'account.navMenu' : 'account.guestMenu')}
          controls={menuId}
          hideClass={user ? 'min-[1024px]:hidden' : 'min-[600px]:hidden'}
          onClick={toggleMenu}
        />
        {user && (
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={t('account.menu')}
            aria-expanded={isMenuOpen}
            aria-controls={menuId}
            onClick={toggleMenu}
            className={classes(
              menuButtonClass,
              `
                border-transparent
                max-[1023px]:hidden
              `,
            )}
            style={
              isMenuOpen
                ? {
                    background:
                      'linear-gradient(var(--color-panel), var(--color-panel)) padding-box, linear-gradient(135deg, var(--color-accent), var(--color-action)) border-box',
                  }
                : undefined
            }
          >
            <Avatar email={user.email} avatarUrl={user.avatarUrl} />
          </button>
        )}
      </AppHeader>

      <div className={layoutClass} data-menu={isMenuOpen ? 'open' : 'closed'}>
        <AccountMenu
          id={menuId}
          open={isMenuOpen}
          user={user}
          onNavigate={closeMenuOnPhone}
        />
        <div className={contentClass}>{children}</div>
      </div>
    </div>
  );
}
