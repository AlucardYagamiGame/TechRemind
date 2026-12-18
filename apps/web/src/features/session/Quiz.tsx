import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { CheckIcon, CloseIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { InlineText } from './InlineText.tsx';
import { useSession } from './SessionContext.ts';
import type { AnswerStatus } from './sessionReducer.ts';
import { useSaveAnswer } from './useSaveAnswer.ts';
import { classes } from '../../lib/classes.ts';

const letters = ['A', 'B', 'C', 'D'];

interface QuizProps {
  question: SessionQuestion;
  chosen: AnswerStatus | null;
  isUser: boolean;
  previous: ReactNode;
}

export function Quiz({ question, chosen, isUser, previous }: QuizProps) {
  const { t, language } = useI18n();
  const { answer, next } = useSession();
  const { saving, saved, failed, save } = useSaveAnswer(question.id);
  const [picked, setPicked] = useState<number | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const answered = chosen !== null;

  useEffect(() => {
    if (answered && !saving) nextButton.current?.focus();
  }, [answered, saving]);

  async function pick(index: number, isCorrect: boolean) {
    const status = isCorrect ? 'known' : 'unknown';
    setPicked(index);
    answer(status);
    if (isUser) await save(status);
  }

  return (
    <>
      <div
        role="group"
        aria-label={t('session.options')}
        className="
          flex flex-col gap-2
          max-[1024px]:gap-3
        "
      >
        {question.options?.map((option, index) => {
          const right = answered && option.isCorrect;
          const wrong = answered && picked === index && !option.isCorrect;
          const tone = right
            ? 'border-success bg-success-surface shadow-[0_0_20px_-12px_var(--color-success)]'
            : wrong
              ? 'border-danger bg-danger-surface'
              : answered
                ? 'border-line bg-surface opacity-60'
                : `
                  border-line bg-surface
                  hover:border-accent hover:bg-accent-tint
                  lg:hover:-translate-y-0.5 motion-reduce:hover:translate-y-0
                `;

          return (
            <button
              key={option.text.en}
              type="button"
              disabled={answered}
              onClick={() => pick(index, option.isCorrect)}
              className={classes(
                `
                  group flex min-h-13 cursor-pointer items-center gap-3
                  rounded-2xl border px-3.5 py-3 text-left text-[15px]
                  backdrop-blur-xl leading-5.5
                  transition-[border-color,background-color,translate]
                  duration-150 ease-out
                  disabled:cursor-default
                `,
                tone,
              )}
            >
              <span
                className="
                  flex size-7 flex-none items-center justify-center rounded-full
                  bg-raised text-[13px] font-semibold transition-colors
                  duration-150 ease-out
                  group-enabled:group-hover:bg-accent/30
                "
              >
                {letters[index]}
              </span>
              <span className="min-w-0 flex-1">
                <InlineText text={option.text[language]} />
              </span>
              {right && (
                <span
                  className="
                    flex flex-none items-center gap-1 text-[13px] font-semibold
                    text-success
                  "
                >
                  <CheckIcon className="size-4" />
                  {t('session.correct')}
                </span>
              )}
              {wrong && (
                <span
                  className="
                    flex flex-none items-center gap-1 text-[13px] font-semibold
                    text-danger
                  "
                >
                  <CloseIcon className="size-4" />
                  {t('session.yourAnswer')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {chosen === 'unknown' && question.explanation && (
        <div
          role="status"
          className="
            flex flex-col gap-2 rounded-2xl border border-l-2 border-line
            border-l-accent bg-surface px-4.5 py-4 backdrop-blur-xl
          "
        >
          <span
            className="
              text-xs font-semibold tracking-wider text-muted uppercase
            "
          >
            {t('session.why')}
          </span>
          <p className="text-base leading-6.5">
            <InlineText text={question.explanation[language]} />
          </p>
        </div>
      )}
      {chosen === 'known' && !saving && (
        <p role="status" className="text-[15px] font-medium text-success">
          {t(saved ? 'session.correctSaved' : 'session.correctOnly')}
        </p>
      )}
      {failed && <Alert tone="error">{t('session.saveError')}</Alert>}

      <div
        className="
          flex justify-between gap-3
          max-[1024px]:mt-3
        "
      >
        {previous}
        {answered ? (
          <Button
            ref={nextButton}
            disabled={saving}
            onClick={next}
            className="
              flex-1 px-6
              min-[600px]:ml-auto min-[600px]:flex-none
            "
          >
            {t(saving ? 'session.saving' : 'session.next')}
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={next}
            className="
              flex-1 px-6
              min-[600px]:mr-auto min-[600px]:flex-none
            "
          >
            {t('session.skip')}
          </Button>
        )}
      </div>
    </>
  );
}
