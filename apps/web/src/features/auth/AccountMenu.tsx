import { useId } from 'react';
import { Link, NavLink } from 'react-router';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import {
  ActivityIcon,
  ArrowRightIcon,
  BoltIcon,
  DashboardIcon,
  ChartIcon,
  FolderIcon,
  HistoryIcon,
  MailIcon,
  UserIcon,
} from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { Avatar } from './Avatar.tsx';
import { LogoutButton } from './LogoutButton.tsx';
import { classes } from '../../lib/classes.ts';
import { primaryHoverClass } from '../../lib/primaryHoverClass.ts';

interface AccountMenuProps {
  id: string;
  open: boolean;
  user: PublicUser | null;
  onNavigate: () => void;
}

const asideClass = `
  relative z-30 col-start-1 row-start-1 min-h-0 min-w-0 transition-[visibility]
  duration-250
  motion-reduce:transition-none
  max-[600px]:col-end-3
`;

const panelClass = `
  sticky top-16 flex h-[calc(100dvh-4rem)] w-full flex-col overflow-y-auto
  border-r border-line bg-surface backdrop-blur-xl transition-transform
  duration-250
  motion-reduce:transition-none
  min-[600px]:w-(--side-panel)
`;

const navLinkClass = `
  group/nav relative flex min-h-11 items-center gap-3 rounded-[10px] px-3
  text-[15px] font-medium transition-colors duration-200 ease-out
  aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent
  aria-[current=page]:shadow-[inset_0_0_0_1px_rgb(63_216_255/0.18)]
  aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2.5
  aria-[current=page]:before:left-0 aria-[current=page]:before:w-0.75
  aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-accent
  not-aria-[current=page]:text-muted
  not-aria-[current=page]:hover:text-ink
  max-[600px]:min-h-14 max-[600px]:gap-4 max-[600px]:text-lg
  max-[600px]:[&_svg]:size-6
`;

const avatarClass = `
  flex size-13 flex-none items-center justify-center rounded-full bg-accent-tint
  text-[17px] font-bold text-accent
  max-[600px]:size-16 max-[600px]:text-2xl
`;

export function AccountMenu({ id, open, user, onNavigate }: AccountMenuProps) {
  const { t } = useI18n();
  const guestTitleId = useId();
  const name = user ? user.email : t('account.guest');

  return (
    <aside
      id={id}
      aria-label={t('account.menuLabel')}
      className={classes(
        asideClass,
        open ? 'visible' : 'invisible',
        user ? '' : 'min-[600px]:hidden',
      )}
    >
      <div
        className={classes(
          panelClass,
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div
          className="
            flex items-center gap-3 px-4 pt-5 pb-4
            max-[600px]:gap-4 max-[600px]:pt-6 max-[600px]:pb-5
          "
        >
          <div aria-hidden="true" className={avatarClass}>
            {user ? (
              <Avatar email={user.email} avatarUrl={user.avatarUrl} />
            ) : (
              name.charAt(0).toUpperCase()
            )}
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span
              className="
                max-w-full truncate text-[15px] font-semibold
                max-[600px]:text-lg
              "
              title={name}
            >
              {name}
            </span>
            {user?.role === 'admin' ? (
              <span
                className="
                  rounded-md bg-accent-tint px-2 py-0.5 text-xs font-semibold
                  text-accent
                  max-[600px]:text-sm
                "
              >
                {t('account.admin')}
              </span>
            ) : (
              <span
                className="
                  text-[13px] text-muted
                  max-[600px]:text-base
                "
              >
                {t(user ? 'account.subtitle' : 'account.guestSubtitle')}
              </span>
            )}
          </div>
        </div>

        <nav
          aria-label={t('account.nav')}
          className="flex flex-col gap-1 px-2.5 py-1"
        >
          <NavLink to="/" end onClick={onNavigate} className={navLinkClass}>
            <DashboardIcon
              className="
                size-5 flex-none transition-transform duration-200 ease-out
                group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
              "
            />
            {t('account.dashboard')}
          </NavLink>
          {user && (
            <NavLink
              to="/profile"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <UserIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.profile')}
            </NavLink>
          )}
          {user && (
            <NavLink
              to="/activity"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <ActivityIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.activity')}
            </NavLink>
          )}
          {user && (
            <NavLink
              to="/history"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <HistoryIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.history')}
            </NavLink>
          )}
          {user && (
            <NavLink
              to="/collections"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <FolderIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.collections')}
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink
              to="/analytics"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <ChartIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.analytics')}
            </NavLink>
          )}
          {user && (
            <NavLink
              to="/contact"
              onClick={onNavigate}
              className={navLinkClass}
            >
              <MailIcon
                className="
                  size-5 flex-none transition-transform duration-200 ease-out
                  group-not-aria-[current=page]/nav:group-hover/nav:translate-x-0.5
                "
              />
              {t('account.contact')}
            </NavLink>
          )}
        </nav>

        <div
          className="
            mt-3 flex flex-col gap-2 border-t border-line px-4 pt-4 pb-3
            min-[1024px]:hidden
          "
        >
          <LanguageToggle fullNames />
        </div>

        {user ? (
          <div className="mt-auto flex flex-col gap-2 border-t border-line p-2.5">
            <LogoutButton />
          </div>
        ) : (
          <section
            aria-labelledby={guestTitleId}
            className="
              mx-4 my-auto flex flex-col items-center gap-5 rounded-3xl border
              border-line bg-surface px-5 pt-7
              pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center
            "
          >
            <span
              aria-hidden="true"
              className="
                flex size-16 items-center justify-center rounded-full border
                border-accent/30 bg-accent-tint text-accent
                shadow-[0_0_32px_-12px_var(--color-accent)]
              "
            >
              <BoltIcon className="size-7" />
            </span>
            <div className="flex flex-col gap-2">
              <h2
                id={guestTitleId}
                className="text-2xl font-semibold tracking-[-0.03em]"
              >
                {t('auth.register.title')}
              </h2>
              <p className="text-base leading-6 text-muted">
                {t('auth.register.subtitle')}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3">
              <Link
                to="/register"
                onClick={onNavigate}
                className={`
                  flex min-h-14 items-center justify-center gap-2 rounded-full
                  text-lg font-semibold transition-[background-position]
                  duration-300 ease-out
                  ${primaryHoverClass}
                `}
              >
                {t('auth.link.createAccount')}
                <ArrowRightIcon aria-hidden="true" className="size-5" />
              </Link>
              <Link
                to="/login"
                onClick={onNavigate}
                className="
                  flex min-h-14 items-center justify-center rounded-full border
                  border-line bg-field text-lg font-semibold transition-colors
                  duration-200 ease-out
                  hover:border-control hover:bg-raised
                "
              >
                {t('auth.link.login')}
              </Link>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
