import type { SaveProgressInput } from '../../../../api/src/progress/schemas.ts';
import type { CreateSessionInput } from '../../../../api/src/sessions/schemas.ts';
import type { SessionQuestion } from '../../../../api/src/sessions/service.ts';
import type { LocalizedText } from '../../../../api/src/topics/service.ts';

export type AnswerStatus = SaveProgressInput['status'];

export type Outcome = AnswerStatus | 'skipped';

export interface SessionTopic {
  slug: string;
  name: LocalizedText;
}

export interface SessionStart {
  mode: CreateSessionInput['mode'];
  topics: SessionTopic[];
  questions: SessionQuestion[];
}

export interface Session extends SessionStart {
  viewer: string | null;
  outcomes: Outcome[];
  pendingAnswer: AnswerStatus | null;
  finished: boolean;
}

export type SessionAction =
  | { type: 'start'; viewer: string | null; start: SessionStart }
  | { type: 'answer'; status: AnswerStatus }
  | { type: 'next' }
  | { type: 'finish' }
  | { type: 'clear' };

export function sessionReducer(
  session: Session | null,
  action: SessionAction,
): Session | null {
  if (action.type === 'start') {
    return {
      ...action.start,
      viewer: action.viewer,
      outcomes: [],
      pendingAnswer: null,
      finished: false,
    };
  }
  if (action.type === 'clear') return null;
  if (!session || session.finished) return session;
  if (action.type === 'answer')
    return { ...session, pendingAnswer: action.status };

  const outcomes: Outcome[] = [
    ...session.outcomes,
    session.pendingAnswer ?? 'skipped',
  ];
  const finished =
    action.type === 'finish' || outcomes.length === session.questions.length;
  return { ...session, outcomes, pendingAnswer: null, finished };
}
