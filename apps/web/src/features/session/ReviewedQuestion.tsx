import type { ReactNode } from 'react';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import { Button } from '../../components/Button.tsx';
import { CheckIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { InlineText } from './InlineText.tsx';
import { QuestionHeading } from './QuestionHeading.tsx';
import type { Outcome } from './sessionReducer.ts';
import { pickText } from '../../lib/localized.ts';

const outcomeLabels = {
  known: 'session.rating.known',
  for_review: 'session.rating.forReview',
  unknown: 'session.rating.unknown',
  skipped: 'session.result.skipped',
} as const;

const panelClass = `
  flex flex-col gap-2 rounded-[14px] border border-line bg-surface px-4.5 py-4
`;

const labelClass = 'text-xs font-semibold tracking-wider text-muted uppercase';

interface ReviewedQuestionProps {
  question: SessionQuestion;
  outcome: Outcome;
  topicName: string;
  previous: ReactNode;
  onReturn: () => void;
}

export function ReviewedQuestion({
  question,
  outcome,
  topicName,
  previous,
  onReturn,
}: ReviewedQuestionProps) {
  const { t, language } = useI18n();

  return (
    <article
      className="
        flex flex-col gap-5
        max-[1024px]:gap-8
        min-[1024px]:gap-12
      "
    >
      <QuestionHeading
        topicName={topicName}
        prompt={pickText(question.prompt, language)}
      />
      <div
        className="
          flex flex-col gap-4
          max-[1024px]:gap-6
        "
      >
        {question.options ? (
          <ul aria-label={t('session.options')} className="flex flex-col gap-2">
            {question.options.map((option) => (
              <li
                key={option.text.en}
                className={
                  option.isCorrect
                    ? `
                      flex items-center gap-3 rounded-xl border border-success
                      bg-success-surface px-3.5 py-3 text-[15px]
                    `
                    : `
                      flex items-center gap-3 rounded-xl border border-line
                      bg-surface px-3.5 py-3 text-[15px] opacity-60
                    `
                }
              >
                <span className="min-w-0 flex-1">
                  <InlineText text={option.text[language]} />
                </span>
                {option.isCorrect && (
                  <span
                    className="
                      flex flex-none items-center gap-1 text-[13px]
                      font-semibold text-success
                    "
                  >
                    <CheckIcon className="size-4" />
                    {t('session.correct')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <section
            aria-label={t('session.referenceAnswer')}
            className={panelClass}
          >
            <span aria-hidden="true" className={labelClass}>
              {t('session.answer')}
            </span>
            <p className="text-base leading-6.5">
              <InlineText text={pickText(question.answer, language)} />
            </p>
          </section>
        )}
        {question.options && question.explanation && (
          <div className={panelClass}>
            <span className={labelClass}>{t('session.why')}</span>
            <p className="text-base leading-6.5">
              <InlineText text={question.explanation[language]} />
            </p>
          </div>
        )}
        <p className="text-[15px] font-medium text-muted">
          {t('session.reviewResult', { result: t(outcomeLabels[outcome]) })}
        </p>
        <div className="flex justify-between gap-3">
          {previous}
          <Button
            onClick={onReturn}
            className="
              flex-1 px-6
              min-[600px]:ml-auto min-[600px]:flex-none
            "
          >
            {t('session.backToCurrent')}
          </Button>
        </div>
      </div>
    </article>
  );
}
