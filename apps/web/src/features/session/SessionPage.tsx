import { Navigate } from 'react-router';
import { useSession } from './SessionContext.ts';
import { SessionHeader } from './SessionHeader.tsx';

export function SessionPage() {
  const { session, finish } = useSession();
  if (!session || session.finished) return <Navigate to="/" replace />;

  return (
    <SessionHeader
      mode={session.mode}
      number={session.outcomes.length + 1}
      total={session.questions.length}
      onFinish={finish}
    />
  );
}
