import { Navigate } from 'react-router';
import { useI18n } from '../../hooks/useI18n.ts';
import { useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { FinishButton } from './FinishButton.tsx';
import { QuestionHeading } from './QuestionHeading.tsx';
import { Quiz } from './Quiz.tsx';
import { SelfCheck } from './SelfCheck.tsx';
import { useSession } from './SessionContext.ts';
import { SessionHeader } from './SessionHeader.tsx';
import { SessionProgress } from './SessionProgress.tsx';

const belowDesktop = '(max-width: 1023.98px)';

export function SessionPage() {
  const { t, language } = useI18n();
  const { session, finish } = useSession();
  const compact = useMediaQuery(belowDesktop);
  if (!session) return <Navigate to="/" replace />;
  if (session.finished) return <Navigate to="/session/result" replace />;

  const number = session.outcomes.length + 1;
  const total = session.questions.length;
  const question = session.questions[session.outcomes.length];
  const Card = session.mode === 'quiz' ? Quiz : SelfCheck;
  const topic = session.topics.find((item) => item.slug === question.topicSlug);

  return (
    <>
      <SessionHeader
        mode={session.mode}
        number={number}
        total={total}
        showProgress={compact}
        corner={!compact && <FinishButton compact={false} onClick={finish} />}
      />
      <main
        className="
          mx-auto w-full max-w-180 px-4 pt-6 pb-8
          min-[600px]:px-6
          min-[1024px]:max-w-240 min-[1024px]:pt-8
        "
      >
        <div className="flex flex-col gap-6">
          {!compact && (
            <div className="flex flex-col gap-3">
              <span className="text-base font-medium text-muted">
                {t('session.questionNumber', { number, total })}
              </span>
              <SessionProgress number={number} total={total} />
            </div>
          )}
          <article
            key={question.id}
            className="
              flex flex-col gap-5
              min-[1024px]:gap-12
            "
          >
            <QuestionHeading
              topicName={topic?.name[language] ?? ''}
              prompt={question.prompt[language]}
            />
            <Card
              question={question}
              chosen={session.pendingAnswer}
              isUser={session.viewer !== null}
            />
          </article>
        </div>
        {compact && (
          <div className="mt-12 flex justify-center">
            <FinishButton compact onClick={finish} />
          </div>
        )}
      </main>
    </>
  );
}
