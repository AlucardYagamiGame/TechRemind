import { effectiveStatus, type DecayTtls } from '../domain/decay.ts';
import { buildQueue, shuffle, type QuestionStatus } from '../domain/queue.ts';
import { AppError } from '../http/errors.ts';
import type { LocalizedText } from '../topics/service.ts';
import type {
  QuestionProgressRow,
  QuizOptionRow,
  SessionQuestionRow,
  SessionsRepository,
} from './repository.ts';
import type { CreateSessionInput, ShortcutSessionInput } from './schemas.ts';

export interface SessionOption {
  text: LocalizedText;
  isCorrect: boolean;
}

export interface SessionQuestion {
  id: string;
  slug: string | null;
  topicSlug: string | null;
  collectionId: string | null;
  mode: CreateSessionInput['mode'];
  prompt: LocalizedText;
  answer: LocalizedText;
  explanation: LocalizedText | null;
  status: QuestionStatus;
  options?: SessionOption[];
}

export interface Shortcuts {
  unknownCount: number;
  forReviewCount: number;
  hasProgress: boolean;
}

export interface SessionsService {
  createSession(
    input: CreateSessionInput,
    userId?: string,
    role?: string,
  ): Promise<SessionQuestion[]>;
  getShortcuts(userId?: string): Promise<Shortcuts>;
  createShortcutSession(
    input: ShortcutSessionInput,
    userId?: string,
  ): Promise<SessionQuestion[]>;
}

export interface SessionsServiceOptions {
  repository: SessionsRepository;
  ttls: DecayTtls;
  now?: () => Date;
  random?: () => number;
}

const warmupSize = 5;
const reviewLimit = 20;

function toSessionQuestion(
  question: SessionQuestionRow,
  status: QuestionStatus,
  mode: SessionQuestion['mode'],
): SessionQuestion {
  const { explanationUk, explanationEn } = question;
  return {
    id: question.id,
    slug: question.slug,
    topicSlug: question.topicSlug,
    collectionId: question.collectionId,
    mode,
    prompt: { uk: question.promptUk, en: question.promptEn },
    answer: { uk: question.answerUk, en: question.answerEn },
    explanation:
      explanationUk || explanationEn
        ? { uk: explanationUk ?? '', en: explanationEn ?? '' }
        : null,
    status,
  };
}

const toOption = (row: QuizOptionRow): SessionOption => ({
  text: { uk: row.textUk, en: row.textEn },
  isCorrect: row.isCorrect,
});

export function createSessionsService(
  options: SessionsServiceOptions,
): SessionsService {
  const { repository, ttls } = options;
  const now = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;

  function toCandidates(
    rows: SessionQuestionRow[],
    progress: QuestionProgressRow[],
  ) {
    const progressById = new Map(
      progress.map((item) => [item.questionId, item]),
    );
    const current = now();
    return rows.map((question) => {
      const saved = progressById.get(question.id);
      const status: QuestionStatus = saved
        ? effectiveStatus(saved.status, saved.statusUpdatedAt, current, ttls)
        : 'new';
      return {
        id: question.id,
        status,
        statusUpdatedAt: saved?.statusUpdatedAt ?? null,
        question,
      };
    });
  }

  async function loadShortcutCandidates(userId?: string) {
    const rows = await repository.listAllQuestions();
    const progress = userId ? await repository.listAllProgress(userId) : [];
    return toCandidates(rows, progress);
  }

  return {
    async createSession(
      { mode, topicSlugs, collectionIds, count },
      userId,
      role,
    ) {
      if (collectionIds.length > 0) {
        if (!userId)
          throw new AppError('unauthorized', 'Sign in to use Collections');
        if (role !== 'admin')
          throw new AppError('forbidden', 'Collections are not available');
      }

      const topics =
        topicSlugs.length > 0 ? await repository.findTopics(topicSlugs) : [];
      if (topics.length < topicSlugs.length)
        throw new AppError('not_found', 'Topic not found');
      if (mode === 'quiz' && topics.some((topic) => !topic.quizEnabled)) {
        throw new AppError(
          'quiz_not_enabled',
          'Quiz is not enabled for one of the Topics',
        );
      }

      if (userId && collectionIds.length > 0) {
        const owned = await repository.countOwnedCollections(
          userId,
          collectionIds,
        );
        if (owned < collectionIds.length)
          throw new AppError('not_found', 'Collection not found');
      }

      const topicQuestions =
        topics.length > 0
          ? await repository.listQuestions(topics.map((topic) => topic.id))
          : [];
      const collectionQuestions =
        userId && collectionIds.length > 0
          ? await repository.listCollectionQuestions(userId, collectionIds)
          : [];
      const questions = [...topicQuestions, ...collectionQuestions];
      if (count > questions.length)
        throw new AppError('validation_error', 'Invalid request', {
          count: 'too_big',
        });

      const progress = userId
        ? await repository.listProgress(
            userId,
            questions.map((question) => question.id),
          )
        : [];
      const candidates = toCandidates(questions, progress);

      const queue = buildQueue(candidates, count, random);
      const quizOptions =
        mode === 'quiz'
          ? await repository.listQuizOptions(queue.map((item) => item.id))
          : [];

      return queue.map(({ question, status }) => {
        const item = toSessionQuestion(question, status, mode);
        if (mode !== 'quiz') return item;

        const own = quizOptions.filter(
          (option) => option.questionId === question.id,
        );
        return { ...item, options: shuffle(own, random).map(toOption) };
      });
    },

    async getShortcuts(userId) {
      if (!userId)
        return { unknownCount: 0, forReviewCount: 0, hasProgress: false };
      const candidates = await loadShortcutCandidates(userId);
      const count = (status: QuestionStatus) =>
        candidates.filter((item) => item.status === status).length;
      return {
        unknownCount: count('unknown'),
        forReviewCount: count('for_review'),
        hasProgress: candidates.some((item) => item.status !== 'new'),
      };
    },

    async createShortcutSession({ kind }, userId) {
      if (kind === 'review' && !userId)
        throw new AppError('unauthorized', 'Sign in to review Questions');

      const candidates = await loadShortcutCandidates(userId);
      const withStatus = (status: QuestionStatus) =>
        candidates.filter((item) => item.status === status);
      const unknown = withStatus('unknown');
      const pool =
        kind === 'review'
          ? withStatus('for_review')
          : unknown.length > 0
            ? unknown
            : candidates;
      const picked = shuffle(pool, random).slice(
        0,
        kind === 'review' ? reviewLimit : warmupSize,
      );
      if (picked.length === 0)
        throw new AppError('not_found', 'No Questions for this Session');

      return picked.map(({ question, status }) =>
        toSessionQuestion(question, status, 'self_check'),
      );
    },
  };
}
