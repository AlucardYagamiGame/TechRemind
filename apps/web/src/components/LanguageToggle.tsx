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
      className="
        relative grid grid-cols-2 gap-0.5 rounded-[10px] border border-line
        bg-surface p-0.75
      "
    >
      <span
        aria-hidden="true"
        className={classes(
          `
            absolute inset-y-0.75 left-0.75 w-[calc(50%-0.25rem)] rounded-[7px]
            bg-raised transition-transform duration-200 ease-out
            motion-reduce:transition-none
          `,
          language === 'en' && 'translate-x-[calc(100%+0.125rem)]',
        )}
      />
      {languages.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === language}
          onClick={() => setLanguage(option)}
          className={classes(
            'relative cursor-pointer rounded-[7px] font-semibold',
            fullNames
              ? 'min-h-10 flex-1 text-sm'
              : 'min-h-9 min-w-10 text-[13px]',
            'transition-colors duration-200',
            option === language ? 'text-ink' : 'text-muted',
          )}
        >
          {t(fullNames ? `language.name.${option}` : `language.${option}`)}
        </button>
      ))}
    </div>
  );
}
