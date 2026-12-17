import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Language } from '../../lib/language.ts';

const languageNames: Record<Language, string> = {
  uk: 'Українська',
  en: 'English',
};

export function QuestionItem({ question }: { question: QuestionDto }) {
  const { t, language } = useI18n();
  const other: Language = language === 'uk' ? 'en' : 'uk';
  const shown = question.prompt[language] !== '' ? language : other;
  const onlyOne =
    question.prompt[language] === '' || question.prompt[other] === '';

  return (
    <li
      className="
        flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4
      "
    >
      <h2 className="text-[17px] font-semibold">{question.prompt[shown]}</h2>
      <p className="text-[15px]">
        <span className="font-medium">{t('editor.answer')}: </span>
        {question.answer[shown]}
      </p>
      {question.explanation[shown] !== '' && (
        <p className="text-sm text-muted">
          <span className="font-medium">{t('editor.explanation')}: </span>
          {question.explanation[shown]}
        </p>
      )}
      {onlyOne && (
        <p className="text-[13px] text-muted">
          {t('editor.onlyIn', { language: languageNames[shown] })}
        </p>
      )}
    </li>
  );
}
