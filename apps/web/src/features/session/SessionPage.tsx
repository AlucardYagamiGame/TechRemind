import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import { useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { toCollectionSlug } from '../../lib/collectionTopic.ts';
import { FinishButton } from './FinishButton.tsx';
import { QuestionHeading } from './QuestionHeading.tsx';
import { Quiz } from './Quiz.tsx';
import { ReviewedQuestion } from './ReviewedQuestion.tsx';
import { SelfCheck } from './SelfCheck.tsx';
import { useSession } from './SessionContext.ts';
import { SessionHeader } from './SessionHeader.tsx';
import { SessionProgress } from './SessionProgress.tsx';
import { pickText } from '../../lib/localized.ts';

const belowDesktop = '(max-width: 1023.98px)';
const phoneScreen = '(max-width: 599.98px)';

export function SessionPage() {
  const { t, language } = useI18n();
  const { session, checking, finish } = useSession();
  const compact = useMediaQuery(belowDesktop);
  const phone = useMediaQuery(phoneScreen);
  const [viewed, setViewed] = useState<number | null>(null);
  const current = useRef<HTMLElement>(null);
  const wasViewing = useRef(false);

  useEffect(() => {
    if (viewed === null && wasViewing.current) {
      current.current?.querySelector('h1')?.focus();
    }
    wasViewing.current = viewed !== null;
  }, [viewed]);

  if (!session) return checking ? null : <Navigate to="/" replace />;
  if (session.finished) return <Navigate to="/session/result" replace />;

  const answeredCount = session.outcomes.length;
  const shown = viewed ?? answeredCount;
  const number = shown + 1;
  const total = session.questions.length;
  const question = session.questions[answeredCount];
  const Card = session.mode === 'quiz' ? Quiz : SelfCheck;
  const topicName = ({ topicSlug, collectionId }: SessionQuestion) => {
    const slug =
      topicSlug ?? (collectionId ? toCollectionSlug(collectionId) : null);
    return (
      session.topics.find((item) => item.slug === slug)?.name[language] ?? ''
    );
  };
  const previousButton = (
    <Button
      variant="secondary"
      disabled={shown === 0}
      onClick={() => setViewed(shown - 1)}
      className={
        phone
          ? '-my-3 self-start border-transparent! bg-transparent! px-0!'
          : 'flex-none'
      }
    >
      <span aria-hidden="true">← </span>
      {t('session.previous')}
    </Button>
  );

  return (
    <>
      <SessionHeader
        mode={session.mode}
        corner={!compact && <FinishButton onClick={finish} />}
      />
      <main
        className="
          mx-auto w-full max-w-180 px-4 pt-6 pb-8
          min-[600px]:px-6
          min-[1024px]:max-w-240 min-[1024px]:pt-8
        "
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="text-base font-medium text-muted">
              {t('session.questionNumber', { number, total })}
            </span>
            <SessionProgress number={number} total={total} />
          </div>
          {phone && (
            <div className="flex items-center justify-between">
              {previousButton}
              <Button
                variant="secondary"
                onClick={finish}
                className="
                  -my-3 border-transparent! bg-transparent! px-0! text-danger!
                "
              >
                {t('session.finish')}
              </Button>
            </div>
          )}
          {viewed !== null && (
            <ReviewedQuestion
              key={session.questions[viewed].id}
              question={session.questions[viewed]}
              outcome={session.outcomes[viewed]}
              topicName={topicName(session.questions[viewed])}
              previous={!phone && previousButton}
              onReturn={() => setViewed(null)}
            />
          )}
          <article
            key={question.id}
            ref={current}
            hidden={viewed !== null}
            className={
              viewed === null
                ? `
                  flex flex-col gap-5
                  max-[1024px]:gap-8
                  min-[1024px]:gap-12
                `
                : 'hidden'
            }
          >
            <QuestionHeading
              topicName={topicName(question)}
              prompt={pickText(question.prompt, language)}
            />
            <Card
              question={question}
              chosen={session.pendingAnswer}
              isUser={session.viewer !== null}
              previous={!phone && previousButton}
            />
          </article>
        </div>
        {compact && !phone && (
          <div className="mt-28 flex justify-center">
            <FinishButton onClick={finish} />
          </div>
        )}
      </main>
    </>
  );
}
