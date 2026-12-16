import { Navigate } from 'react-router';
import { AppFooter } from '../../components/AppFooter.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Language } from '../../lib/language.ts';
import { AccountShell } from './AccountShell.tsx';
import { Avatar } from './Avatar.tsx';
import { useAuth } from './AuthContext.ts';
import { LogoutButton } from './LogoutButton.tsx';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { classes } from '../../lib/classes.ts';

const languages: Language[] = ['uk', 'en'];
const card = 'rounded-2xl border border-line bg-surface p-6';

export function ProfilePage() {
  const { t, language, setLanguage } = useI18n();
  const { user, checking } = useAuth();

  if (!user) return checking ? null : <Navigate to="/" replace />;

  return (
    <AccountShell>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
          `,
          pageColumnClass,
        )}
      >
        <div
          className="
            flex max-w-180 flex-col gap-5
            min-[1024px]:max-w-none
          "
        >
          <h1 className="text-[30px] leading-9 font-bold tracking-[-0.015em]">
            {t('account.profile')}
          </h1>

          <section
            className={`
              flex items-center gap-4
              ${card}
            `}
          >
            <div
              aria-hidden="true"
              className="
                flex size-18 flex-none items-center justify-center rounded-full
                bg-accent-tint text-2xl font-bold text-accent
              "
            >
              <Avatar email={user.email} avatarUrl={user.avatarUrl} />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span
                className="truncate text-xl font-semibold"
                title={user.email}
              >
                {user.email}
              </span>
              <span className="text-sm text-muted">
                {t('profile.avatarHint')}
              </span>
            </div>
          </section>

          <section
            className={`
              flex flex-col gap-4
              ${card}
            `}
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold">
                {t('profile.languageTitle')}
              </h2>
              <p className="text-sm leading-5.25 text-muted">
                {t('profile.languageText')}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label={t('profile.languageTitle')}
              className="flex flex-wrap gap-2.5"
            >
              {languages.map((option) => (
                <label
                  key={option}
                  className="
                    flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl
                    border border-line bg-field px-4.5 text-[15px] font-medium
                    has-checked:border-accent has-checked:bg-accent-tint
                  "
                >
                  <input
                    type="radio"
                    name="language"
                    checked={option === language}
                    onChange={() => setLanguage(option)}
                    className="size-4 accent-accent"
                  />
                  {t(`language.name.${option}`)}
                </label>
              ))}
            </div>
          </section>

          <section
            className={`
              flex flex-wrap items-center justify-between gap-4
              ${card}
            `}
          >
            <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
              <h2 className="text-xl font-semibold">
                {t('profile.logoutTitle')}
              </h2>
              <p className="text-sm leading-5.25 text-muted">
                {t('profile.logoutText')}
              </p>
            </div>
            <LogoutButton
              className="
                inline-flex items-center gap-2 rounded-xl border border-line
                bg-field px-4.5 font-medium
              "
            />
          </section>
        </div>
      </main>
      <AppFooter />
    </AccountShell>
  );
}
