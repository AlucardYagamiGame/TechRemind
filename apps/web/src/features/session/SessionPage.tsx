import { Navigate } from 'react-router';
import { useI18n } from '../../hooks/useI18n.ts';
import { QuestionHeading } from './QuestionHeading.tsx';
import { Quiz } from './Quiz.tsx';
import { SelfCheck } from './SelfCheck.tsx';
import { useSession } from './SessionContext.ts';
import { SessionHeader } from './SessionHeader.tsx';

export function SessionPage() {
  const { language } = useI18n();
  const { session, finish } = useSession();
  if (!session) return <Navigate to="/" replace />;
  if (session.finished) return <Navigate to="/session/result" replace />;

  const question = session.questions[session.outcomes.length];
  const Card = session.mode === 'quiz' ? Quiz : SelfCheck;
  const topic = session.topics.find((item) => item.slug === question.topicSlug);

  return (
    <>
      <SessionHeader
        mode={session.mode}
        number={session.outcomes.length + 1}
        total={session.questions.length}
        onFinish={finish}
      />
      <main
        className="
          mx-auto w-full max-w-180 px-4 pt-6 pb-8
          min-[600px]:px-6
        "
      >
        <article key={question.id} className="flex flex-col gap-5">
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
      </main>
    </>
  );
}
