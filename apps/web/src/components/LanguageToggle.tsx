import { useI18n } from '../hooks/useI18n.ts';
import type { Language } from '../lib/language.ts';
import { classes } from '../lib/classes.ts';

const languages: Language[] = ['uk', 'en'];

export function LanguageToggle({ fullNames = false }: { fullNames?: boolean }) {
  const { t, language, setLanguage } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('language.label')}
      className={classes(
        'relative grid grid-cols-2 gap-0.5 border border-line bg-surface p-0.75',
        fullNames ? 'rounded-xl' : 'rounded-[10px]',
      )}
    >
      <span
        aria-hidden="true"
        className={classes(
          `
            absolute inset-y-0.75 left-0.75 w-[calc(50%-0.25rem)] bg-raised
            transition-transform duration-200 ease-out
            motion-reduce:transition-none
          `,
          fullNames ? 'rounded-[9px]' : 'rounded-[7px]',
          language === 'en' && 'translate-x-[calc(100%+0.125rem)]',
        )}
      />
      {languages.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === language}
          aria-label={fullNames ? t(`language.name.${option}`) : undefined}
          onClick={() => setLanguage(option)}
          className={classes(
            'relative cursor-pointer font-semibold',
            fullNames
              ? `
                min-h-14 flex-1 rounded-[9px] text-lg
                min-[600px]:min-h-11 min-[600px]:text-[15px]
              `
              : 'min-h-9 min-w-10 rounded-[7px] text-[13px]',
            'transition-colors duration-200',
            option === language ? 'text-ink' : 'text-muted',
          )}
        >
          {fullNames ? (
            <>
              <span className="min-[600px]:hidden">
                {t(`language.name.${option}`)}
              </span>
              <span
                aria-hidden="true"
                className="
                  hidden
                  min-[600px]:inline
                "
              >
                {t(`language.${option}`)}
              </span>
            </>
          ) : (
            t(`language.${option}`)
          )}
        </button>
      ))}
    </div>
  );
}
