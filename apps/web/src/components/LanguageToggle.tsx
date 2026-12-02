import { useI18n } from '../hooks/useI18n.ts';
import type { Language } from '../lib/language.ts';

const languages: Language[] = ['uk', 'en'];

export function LanguageToggle() {
  const { t, language, setLanguage } = useI18n();

  return (
    <div role="group" aria-label={t('language.label')} className="flex gap-0.5 rounded-[10px] border border-line bg-surface p-0.75">
      {languages.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === language}
          onClick={() => setLanguage(option)}
          className={`min-h-9 min-w-10 cursor-pointer rounded-[7px] text-[13px] font-semibold ${
            option === language ? 'bg-raised text-ink' : 'text-muted'
          }`}
        >
          {t(`language.${option}`)}
        </button>
      ))}
    </div>
  );
}
