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
        flex gap-0.5 rounded-[10px] border border-line bg-surface p-0.75
      "
    >
      {languages.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === language}
          onClick={() => setLanguage(option)}
          className={classes(
            'cursor-pointer rounded-[7px] font-semibold',
            fullNames
              ? 'min-h-10 flex-1 text-sm'
              : 'min-h-9 min-w-10 text-[13px]',
            option === language ? 'bg-raised text-ink' : 'text-muted',
          )}
        >
          {t(fullNames ? `language.name.${option}` : `language.${option}`)}
        </button>
      ))}
    </div>
  );
}
