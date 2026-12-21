import { useRef } from 'react';
import { Link, Navigate } from 'react-router';
import { AppFooter } from '../../components/AppFooter.tsx';
import { ImageIcon, SpinnerIcon } from '../../components/icons.tsx';
import { PillChoice } from '../../components/PillChoice.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { Language } from '../../lib/language.ts';
import { AccountShell } from './AccountShell.tsx';
import { Avatar } from './Avatar.tsx';
import { useAuth } from './AuthContext.ts';
import { LogoutButton } from './LogoutButton.tsx';
import { useAvatar } from './useAvatar.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { classes } from '../../lib/classes.ts';

const languages: Language[] = ['uk', 'en'];
const card = 'rounded-2xl border border-line bg-surface p-6 backdrop-blur-xl';

export function ProfilePage() {
  const { t, language, setLanguage } = useI18n();
  const { user, checking } = useAuth();
  const { busy, problem, upload, remove } = useAvatar();
  const fileInput = useRef<HTMLInputElement>(null);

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
          <h1
            className="
              text-[34px] leading-[1.02] font-semibold tracking-[-0.045em]
              min-[600px]:text-[44px]
            "
          >
            {t('account.profile')}
          </h1>

          <section
            className={`
              flex items-start gap-4
              max-[600px]:grid max-[600px]:grid-cols-[auto_minmax(0,1fr)]
              max-[600px]:items-center max-[600px]:gap-y-3
              ${card}
            `}
          >
            <button
              type="button"
              disabled={busy}
              aria-label={t('profile.changePhoto')}
              onClick={() => fileInput.current?.click()}
              className="
                group/avatar relative flex size-18 flex-none cursor-pointer
                items-center justify-center overflow-hidden rounded-full
                bg-accent-tint text-2xl font-bold text-accent
                disabled:cursor-wait
              "
            >
              <Avatar email={user.email} avatarUrl={user.avatarUrl} />
              <span
                aria-hidden="true"
                className="
                  absolute inset-0 flex items-center justify-center
                  bg-accent-strong text-white opacity-0 transition-opacity
                  duration-200
                  group-enabled/avatar:group-hover/avatar:opacity-100
                  group-disabled/avatar:opacity-100
                "
              >
                {busy ? (
                  <SpinnerIcon className="size-6 animate-spin" />
                ) : (
                  <ImageIcon className="size-6" />
                )}
              </span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 self-center">
              <span
                className="truncate text-xl font-semibold"
                title={user.email}
              >
                {user.email}
              </span>
              <span className="text-sm text-muted">
                {t('profile.avatarHint')}
              </span>
              {problem && (
                <p role="alert" className="text-sm text-danger">
                  {problem === 'bad_type'
                    ? t('profile.avatarBadType')
                    : problem === 'too_large'
                      ? t('profile.avatarTooLarge')
                      : t(errorKey(problem))}
                </p>
              )}
            </div>
            {user.avatarUrl ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
                className="
                  flex min-h-9 flex-none cursor-pointer items-center
                  rounded-full border border-line px-3.5 text-[13px] font-medium
                  text-muted transition-colors duration-200 ease-out
                  not-disabled:hover:border-danger/50
                  not-disabled:hover:text-danger
                  disabled:cursor-wait
                  max-[600px]:col-start-2 max-[600px]:justify-self-start
                "
              >
                {t('profile.removePhoto')}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
                className="
                  flex min-h-9 flex-none cursor-pointer items-center
                  rounded-full border border-line px-3.5 text-[13px] font-medium
                  text-muted transition-colors duration-200 ease-out
                  not-disabled:hover:border-success/50
                  not-disabled:hover:text-success
                  disabled:cursor-wait
                  max-[600px]:col-start-2 max-[600px]:justify-self-start
                "
              >
                {t('profile.addPhoto')}
              </button>
            )}
          </section>

          <div
            className="
              grid gap-5
              min-[900px]:grid-cols-2
            "
          >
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
              <div role="radiogroup" aria-label={t('profile.languageTitle')}>
                <PillChoice
                  name="language"
                  value={language}
                  options={languages.map((option) => ({
                    value: option,
                    label: t(`language.name.${option}`),
                  }))}
                  onChange={setLanguage}
                />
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
                  {t('profile.passwordTitle')}
                </h2>
                <p className="text-sm leading-5.25 text-muted">
                  {t('profile.passwordText')}
                </p>
              </div>
              <Link
                to="/forgot-password"
                className="
                  inline-flex min-h-11 items-center self-start rounded-full
                  border border-line bg-field px-4.5 font-medium
                  transition-colors duration-200 ease-out
                  hover:border-accent hover:text-accent
                "
              >
                {t('profile.passwordButton')}
              </Link>
            </section>
          </div>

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
                inline-flex items-center gap-2 rounded-full border border-line
                bg-field px-4.5 font-medium transition-colors duration-200
                ease-out
                hover:border-danger-line hover:bg-danger/10 hover:text-danger
              "
            />
          </section>
        </div>
      </main>
      <AppFooter />
    </AccountShell>
  );
}
