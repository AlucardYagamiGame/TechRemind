import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { SourceLink } from '../../components/SourceLink.tsx';
import {
  ForReviewIcon,
  KnownIcon,
  UnknownIcon,
} from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { InlineText } from './InlineText.tsx';
import { useSession } from './SessionContext.ts';
import type { AnswerStatus } from './sessionReducer.ts';
import { useOnPage } from './useOnPage.ts';
import { useSaveAnswer } from './useSaveAnswer.ts';
import { pickText } from '../../lib/localized.ts';
import { splitSource } from '../../lib/source.ts';

const ratings = [
  {
    status: 'known',
    label: 'session.rating.known',
    RatingIcon: KnownIcon,
    tone: 'text-success',
    surface: `
      border-success/25 bg-success/10
      enabled:hover:border-success/60 enabled:hover:bg-success/20
    `,
  },
  {
    status: 'for_review',
    label: 'session.rating.forReview',
    RatingIcon: ForReviewIcon,
    tone: 'text-warning',
    surface: `
      border-warning/25 bg-warning/10
      enabled:hover:border-warning/60 enabled:hover:bg-warning/20
    `,
  },
  {
    status: 'unknown',
    label: 'session.rating.unknown',
    RatingIcon: UnknownIcon,
    tone: 'text-danger',
    surface: `
      border-danger/25 bg-danger/10
      enabled:hover:border-danger/60 enabled:hover:bg-danger/20
    `,
  },
] as const;

interface SelfCheckProps {
  question: SessionQuestion;
  chosen: AnswerStatus | null;
  isUser: boolean;
  previous: ReactNode;
}

export function SelfCheck({
  question,
  chosen,
  isUser,
  previous,
}: SelfCheckProps) {
  const { t, language } = useI18n();
  const { answer, next } = useSession();
  const [revealed, setRevealed] = useState(chosen !== null);
  const { saving, failed, save } = useSaveAnswer(question.id);
  const answerRef = useRef<HTMLElement>(null);
  const onPage = useOnPage();

  useEffect(() => {
    if (revealed) answerRef.current?.focus();
  }, [revealed]);

  async function rate(status: AnswerStatus) {
    if (!isUser) {
      answer(status);
      next();
      return;
    }
    if (await save(status)) {
      answer(status);
      next();
    } else if (onPage.current) {
      answer(status);
    }
  }

  return (
    <div
      className="
        flex flex-col gap-8 pt-2
        max-[1024px]:gap-10
      "
    >
      {revealed && (
        <section
          ref={answerRef}
          tabIndex={-1}
          aria-label={t('session.referenceAnswer')}
          className="
            flex flex-col gap-2 rounded-2xl border border-l-2 border-line
            border-l-accent bg-surface px-4.5 py-4 backdrop-blur-xl
            focus:outline-none
          "
        >
          <span
            aria-hidden="true"
            className="
              text-xs font-semibold tracking-wider text-muted uppercase
            "
          >
            {t('session.answer')}
          </span>
          <p className="text-base leading-6.5">
            <InlineText text={pickText(question.answer, language)} />
          </p>
          <SourceLink
            source={
              question.explanation === null
                ? null
                : splitSource(pickText(question.explanation, language)).source
            }
          />
        </section>
      )}

      {chosen === null && (
        <div
          className="
            flex flex-col-reverse gap-5
            min-[600px]:flex-row min-[600px]:items-center min-[600px]:gap-3
            min-[600px]:justify-between
          "
        >
          <div className="flex gap-3">
            {previous}
            <Button
              variant="secondary"
              disabled={saving}
              onClick={next}
              className="flex-1 px-6"
            >
              {t('session.skip')}
            </Button>
          </div>
          {!revealed && (
            <Button onClick={() => setRevealed(true)} className="px-6">
              {t('session.showAnswer')}
            </Button>
          )}
        </div>
      )}

      <div
        className="
          flex flex-col gap-3
          max-[1024px]:gap-4
        "
      >
        <span className="text-sm font-medium text-muted">
          {t('session.rateQuestion')}
        </span>
        <div
          role="group"
          aria-label={t('session.rateGroup')}
          className="
            grid grid-cols-3 gap-2
            max-[1024px]:gap-3
          "
        >
          {ratings.map(({ status, label, RatingIcon, tone, surface }) => (
            <button
              key={status}
              type="button"
              aria-pressed={chosen === status}
              disabled={chosen !== null || saving}
              onClick={() => rate(status)}
              className={`
                flex min-h-16 cursor-pointer flex-col items-center
                justify-center gap-1 rounded-2xl border text-sm font-semibold
                backdrop-blur-xl
                transition-[background-color,border-color,scale] duration-200
                ease-out
                enabled:active:scale-[0.97]
                disabled:cursor-default
                aria-pressed:border-accent aria-pressed:bg-accent-tint
                min-[600px]:min-h-13 min-[600px]:flex-row min-[600px]:gap-2
                ${surface}
              `}
            >
              <RatingIcon
                className={`
                  size-5
                  ${tone}
                `}
              />
              {t(label)}
            </button>
          ))}
        </div>
        {failed && <Alert tone="error">{t('session.saveError')}</Alert>}
      </div>

      {chosen !== null && (
        <div className="flex justify-between gap-3">
          {previous}
          <Button
            disabled={saving}
            onClick={next}
            className="
              flex-1 px-6
              min-[600px]:ml-auto min-[600px]:flex-none
            "
          >
            {t(saving ? 'session.saving' : 'session.next')}
          </Button>
        </div>
      )}
    </div>
  );
}
