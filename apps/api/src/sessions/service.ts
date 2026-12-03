import { effectiveStatus, type DecayTtls } from '../domain/decay.ts';
import { buildQueue, shuffle, type QuestionStatus } from '../domain/queue.ts';
import { AppError } from '../http/errors.ts';
import type { LocalizedText } from '../topics/service.ts';
import type { QuizOptionRow, SessionsRepository } from './repository.ts';
import type { CreateSessionInput } from './schemas.ts';

export interface SessionOption {
  text: LocalizedText;
  isCorrect: boolean;
}

export interface SessionQuestion {
  id: string;
  slug: string | null;
  topicSlug: string;
  mode: CreateSessionInput['mode'];
  prompt: LocalizedText;
  answer: LocalizedText;
  explanation: LocalizedText | null;
  status: QuestionStatus;
  options?: SessionOption[];
}

export interface SessionsService {
  createSession(
    input: CreateSessionInput,
    userId?: string,
  ): Promise<SessionQuestion[]>;
}

export interface SessionsServiceOptions {
  repository: SessionsRepository;
  ttls: DecayTtls;
  now?: () => Date;
  random?: () => number;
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

  return {
    async createSession({ mode, topicSlugs, count }, userId) {
      const topics = await repository.findTopics(topicSlugs);
      if (topics.length < topicSlugs.length)
        throw new AppError('not_found', 'Topic not found');
      if (mode === 'quiz' && topics.some((topic) => !topic.quizEnabled)) {
        throw new AppError(
          'quiz_not_enabled',
          'Quiz is not enabled for one of the Topics',
        );
      }

      const questions = await repository.listQuestions(
        topics.map((topic) => topic.id),
      );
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
      const progressById = new Map(
        progress.map((item) => [item.questionId, item]),
      );
      const current = now();
      const candidates = questions.map((question) => {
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

      const queue = buildQueue(candidates, count, random);
      const quizOptions =
        mode === 'quiz'
          ? await repository.listQuizOptions(queue.map((item) => item.id))
          : [];

      return queue.map(({ question, status }) => {
        const { explanationUk, explanationEn } = question;
        const item: SessionQuestion = {
          id: question.id,
          slug: question.slug,
          topicSlug: question.topicSlug,
          mode,
          prompt: { uk: question.promptUk, en: question.promptEn },
          answer: { uk: question.answerUk, en: question.answerEn },
          explanation:
            explanationUk && explanationEn
              ? { uk: explanationUk, en: explanationEn }
              : null,
          status,
        };
        if (mode !== 'quiz') return item;

        const own = quizOptions.filter(
          (option) => option.questionId === question.id,
        );
        return { ...item, options: shuffle(own, random).map(toOption) };
      });
    },
  };
}
