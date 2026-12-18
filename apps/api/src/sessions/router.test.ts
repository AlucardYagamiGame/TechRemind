import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import type { LimitValue } from '../config/rate-limits.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type {
  QuestionProgressRow,
  QuizOptionRow,
  SessionQuestionRow,
  SessionsRepository,
  SessionTopicRow,
} from './repository.ts';
import { createSessionsRouter } from './router.ts';
import { createSessionsService, type SessionQuestion } from './service.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const day = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(now.getTime() - days * day);
const keepOrder = () => 0.999999;
const reorder = () => 0;

const topics: SessionTopicRow[] = [
  { id: 'topic-js', slug: 'javascript', quizEnabled: true },
  { id: 'topic-react', slug: 'react', quizEnabled: false },
];

const question = (id: string, topicSlug: string): SessionQuestionRow => ({
  id,
  slug: `${id}-slug`,
  topicSlug,
  collectionId: null,
  promptUk: `${id} питання`,
  promptEn: `${id} prompt`,
  answerUk: `${id} відповідь`,
  answerEn: `${id} answer`,
  explanationUk: null,
  explanationEn: null,
});

const questions: SessionQuestionRow[] = [
  question('known', 'javascript'),
  question('new', 'javascript'),
  {
    ...question('unknown', 'javascript'),
    explanationUk: 'тому що',
    explanationEn: 'because',
  },
  question('expired', 'javascript'),
];

const progress: QuestionProgressRow[] = [
  { questionId: 'known', status: 'known', statusUpdatedAt: daysAgo(1) },
  { questionId: 'unknown', status: 'unknown', statusUpdatedAt: daysAgo(2) },
  { questionId: 'expired', status: 'known', statusUpdatedAt: daysAgo(14) },
];

const options: QuizOptionRow[] = questions.flatMap(({ id }) => [
  { questionId: id, textUk: `${id} так`, textEn: `${id} yes`, isCorrect: true },
  { questionId: id, textUk: `${id} ні`, textEn: `${id} no`, isCorrect: false },
]);

const sessionUsers: Record<string, { userId: string; role: 'user' | 'admin' }> =
  {
    valid: { userId: 'user-1', role: 'user' },
    admin: { userId: 'admin-1', role: 'admin' },
  };

const findSessionUser: AuthService['findSessionUser'] = (token) => {
  const person = sessionUsers[token];
  return Promise.resolve(
    person
      ? {
          user: { email: 'a@example.com', role: person.role, avatarUrl: null },
          userId: person.userId,
          extended: false,
        }
      : undefined,
  );
};

const COLLECTION = '11111111-1111-4111-8111-111111111111';
const OTHER_COLLECTION = '22222222-2222-4222-8222-222222222222';

const privateQuestion = (
  id: string,
  collectionId: string,
): SessionQuestionRow => ({
  id,
  slug: null,
  topicSlug: null,
  collectionId,
  promptUk: '',
  promptEn: `${id} prompt`,
  answerUk: '',
  answerEn: `${id} answer`,
  explanationUk: null,
  explanationEn: 'because',
});

function appWith({
  random = keepOrder,
  limit,
  savedProgress = progress,
  ownedCollectionIds = [],
  collectionRows = [],
}: {
  random?: () => number;
  limit?: LimitValue;
  savedProgress?: QuestionProgressRow[];
  ownedCollectionIds?: string[];
  collectionRows?: SessionQuestionRow[];
} = {}) {
  const repository = {
    findTopics: vi.fn((slugs: string[]) =>
      Promise.resolve(topics.filter((topic) => slugs.includes(topic.slug))),
    ),
    listQuestions: vi.fn(() => Promise.resolve(questions)),
    listProgress: vi.fn(() => Promise.resolve(progress)),
    countOwnedCollections: vi.fn((_ownerId: string, ids: string[]) =>
      Promise.resolve(
        ids.filter((id) => ownedCollectionIds.includes(id)).length,
      ),
    ),
    listCollectionQuestions: vi.fn((_ownerId: string, ids: string[]) =>
      Promise.resolve(
        collectionRows.filter((row) => ids.includes(row.collectionId ?? '')),
      ),
    ),
    listAllQuestions: vi.fn(() => Promise.resolve(questions)),
    listAllProgress: vi.fn(() => Promise.resolve(savedProgress)),
    listQuizOptions: vi.fn((ids: string[]) =>
      Promise.resolve(
        options.filter((option) => ids.includes(option.questionId)),
      ),
    ),
  } satisfies SessionsRepository;
  const service = createSessionsService({
    repository,
    ttls: { knowledgeTtlDays: 14, reviewTtlDays: 30 },
    now: () => now,
    random,
  });
  const optionalUser = createOptionalUser({
    service: { findSessionUser },
    isProduction: false,
  });
  const sessionsRouter = createSessionsRouter({
    service,
    optionalUser,
    ...(limit ? { limit } : {}),
  });
  return { app: createApp({ sessionsRouter }), repository };
}

const start = { mode: 'self_check', topicSlugs: ['javascript'], count: 4 };

const ids = (body: { questions: SessionQuestion[] }) =>
  body.questions.map((item) => item.id);

describe('POST /api/sessions for a Guest', () => {
  it('gives New Questions in random order without reading progress', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions')
      .send({ ...start, count: 2 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      questions: [
        {
          id: 'known',
          slug: 'known-slug',
          topicSlug: 'javascript',
          collectionId: null,
          mode: 'self_check',
          prompt: { uk: 'known питання', en: 'known prompt' },
          answer: { uk: 'known відповідь', en: 'known answer' },
          explanation: null,
          status: 'new',
        },
        {
          id: 'new',
          slug: 'new-slug',
          topicSlug: 'javascript',
          collectionId: null,
          mode: 'self_check',
          prompt: { uk: 'new питання', en: 'new prompt' },
          answer: { uk: 'new відповідь', en: 'new answer' },
          explanation: null,
          status: 'new',
        },
      ],
    });
    expect(repository.listProgress).not.toHaveBeenCalled();
    expect(repository.listQuizOptions).not.toHaveBeenCalled();
  });

  it('follows the random source', async () => {
    const response = await request(appWith({ random: reorder }).app)
      .post('/api/sessions')
      .send(start);

    expect(ids(response.body)).not.toEqual([
      'known',
      'new',
      'unknown',
      'expired',
    ]);
    expect(ids(response.body).sort()).toEqual([
      'expired',
      'known',
      'new',
      'unknown',
    ]);
  });

  it('is treated as a Guest when the cookie is not valid', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', 'auth=stale')
      .send(start);

    expect(response.status).toBe(200);
    expect(repository.listProgress).not.toHaveBeenCalled();
  });
});

describe('POST /api/sessions for a User', () => {
  it('puts For Review, Unknown and New on one level, then Known', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', 'auth=valid')
      .send(start);

    expect(response.status).toBe(200);
    expect(ids(response.body)).toEqual(['new', 'unknown', 'expired', 'known']);
    expect(
      response.body.questions.map((item: SessionQuestion) => item.status),
    ).toEqual(['new', 'unknown', 'for_review', 'known']);
    expect(response.body.questions[1].explanation).toEqual({
      uk: 'тому що',
      en: 'because',
    });
    expect(repository.listProgress).toHaveBeenCalledWith('user-1', [
      'known',
      'new',
      'unknown',
      'expired',
    ]);
  });
});

describe('POST /api/sessions with Collections', () => {
  const admin = 'auth=admin';
  const withCollection = {
    ownedCollectionIds: [COLLECTION],
    collectionRows: [
      privateQuestion('mine-1', COLLECTION),
      privateQuestion('mine-2', COLLECTION),
    ],
  };
  const body = { mode: 'self_check', collectionIds: [COLLECTION], count: 2 };

  it('gives the private Questions of an own Collection to an Admin', async () => {
    const { app, repository } = appWith(withCollection);

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', admin)
      .send(body);

    expect(response.status).toBe(200);
    expect(response.body.questions).toEqual([
      {
        id: 'mine-1',
        slug: null,
        topicSlug: null,
        collectionId: COLLECTION,
        mode: 'self_check',
        prompt: { uk: '', en: 'mine-1 prompt' },
        answer: { uk: '', en: 'mine-1 answer' },
        explanation: { uk: '', en: 'because' },
        status: 'new',
      },
      expect.objectContaining({ id: 'mine-2' }),
    ]);
    expect(repository.countOwnedCollections).toHaveBeenCalledWith('admin-1', [
      COLLECTION,
    ]);
    expect(repository.listCollectionQuestions).toHaveBeenCalledWith('admin-1', [
      COLLECTION,
    ]);
    expect(repository.findTopics).not.toHaveBeenCalled();
    expect(repository.listQuestions).not.toHaveBeenCalled();
  });

  it('mixes Topics and Collections in one Session', async () => {
    const { app } = appWith(withCollection);

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', admin)
      .send({ ...body, topicSlugs: ['javascript'], count: 6 });

    expect(response.status).toBe(200);
    expect(ids(response.body).sort()).toEqual(
      ['expired', 'known', 'mine-1', 'mine-2', 'new', 'unknown'].sort(),
    );
  });

  it('counts the private Questions for the available total', async () => {
    const { app } = appWith(withCollection);
    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', admin)
      .send({ ...body, count: 3 });
    expect(response.status).toBe(400);
    expect(response.body.error.fields).toEqual({ count: 'too_big' });
  });

  it('answers not_found for a Collection the caller does not own', async () => {
    const { app, repository } = appWith(withCollection);

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', admin)
      .send({ ...body, collectionIds: [COLLECTION, OTHER_COLLECTION] });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
    expect(repository.listCollectionQuestions).not.toHaveBeenCalled();
  });

  it('answers unauthorized for a Guest', async () => {
    const { app, repository } = appWith(withCollection);
    const response = await request(app).post('/api/sessions').send(body);
    expect(response.status).toBe(401);
    expect(repository.countOwnedCollections).not.toHaveBeenCalled();
  });

  it('answers forbidden for a User who is not an Admin', async () => {
    const { app, repository } = appWith(withCollection);
    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', 'auth=valid')
      .send(body);
    expect(response.status).toBe(403);
    expect(repository.countOwnedCollections).not.toHaveBeenCalled();
  });

  it.each([
    ['Quiz mode', { mode: 'quiz' }, { collectionIds: 'invalid_value' }],
    [
      'an id that is not a uuid',
      { collectionIds: ['nope'] },
      { 'collectionIds.0': 'invalid_format' },
    ],
    [
      'a repeated id',
      { collectionIds: [COLLECTION, COLLECTION] },
      { collectionIds: 'duplicate' },
    ],
    [
      'too many ids',
      {
        collectionIds: Array.from(
          { length: 21 },
          (_, index) =>
            `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        ),
      },
      { collectionIds: 'too_many' },
    ],
    [
      'empty Topics and Collections',
      { collectionIds: [], topicSlugs: [] },
      { topicSlugs: 'too_few' },
    ],
  ])('rejects %s', async (_name, change, fields) => {
    const { app, repository } = appWith(withCollection);

    const response = await request(app)
      .post('/api/sessions')
      .set('Cookie', admin)
      .send({ ...body, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
      fields,
    });
    expect(repository.countOwnedCollections).not.toHaveBeenCalled();
  });
});

describe('POST /api/sessions in Quiz mode', () => {
  it('adds the options of the queued Questions only', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions')
      .send({ mode: 'quiz', topicSlugs: ['javascript'], count: 1 });

    expect(response.status).toBe(200);
    expect(response.body.questions[0].mode).toBe('quiz');
    expect(response.body.questions[0].options).toEqual([
      { text: { uk: 'known так', en: 'known yes' }, isCorrect: true },
      { text: { uk: 'known ні', en: 'known no' }, isCorrect: false },
    ]);
    expect(repository.listQuizOptions).toHaveBeenCalledWith(['known']);
  });

  it('shuffles the options', async () => {
    const response = await request(appWith({ random: reorder }).app)
      .post('/api/sessions')
      .send({ mode: 'quiz', topicSlugs: ['javascript'], count: 4 });

    for (const item of response.body.questions as SessionQuestion[]) {
      expect(item.options?.map((option) => option.isCorrect)).toEqual([
        false,
        true,
      ]);
    }
  });

  it('rejects a Topic without Quiz', async () => {
    const response = await request(appWith().app)
      .post('/api/sessions')
      .send({ mode: 'quiz', topicSlugs: ['javascript', 'react'], count: 1 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('quiz_not_enabled');
  });
});

describe('POST /api/sessions errors', () => {
  it.each([
    ['no Topics', { topicSlugs: [] }, { topicSlugs: 'too_few' }],
    [
      'a repeated Topic',
      { topicSlugs: ['javascript', 'javascript'] },
      { topicSlugs: 'duplicate' },
    ],
    [
      'too many Topics',
      {
        topicSlugs: Array.from({ length: 21 }, (_, index) => `topic-${index}`),
      },
      { topicSlugs: 'too_many' },
    ],
    ['a count of zero', { count: 0 }, { count: 'too_small' }],
    ['a count above the limit', { count: 501 }, { count: 'too_big' }],
    ['a count that is not whole', { count: 1.5 }, { count: 'invalid_type' }],
    ['an unknown mode', { mode: 'mixed' }, { mode: 'invalid_value' }],
  ])('rejects %s', async (_name, change, fields) => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions')
      .send({ ...start, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
      fields,
    });
    expect(repository.findTopics).not.toHaveBeenCalled();
  });

  it('rejects a request without a body', async () => {
    const response = await request(appWith().app).post('/api/sessions');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });

  it('rejects a count above the available Questions', async () => {
    const response = await request(appWith().app)
      .post('/api/sessions')
      .send({ ...start, count: 5 });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
      fields: { count: 'too_big' },
    });
  });

  it('answers not_found for an unknown Topic', async () => {
    const response = await request(appWith().app)
      .post('/api/sessions')
      .send({ ...start, topicSlugs: ['javascript', 'cobol'] });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('allows 60 requests per minute by default', async () => {
    const response = await request(appWith().app)
      .post('/api/sessions')
      .send(start);

    expect(response.headers['ratelimit-policy']).toBe('60;w=60');
  });

  it('answers too_many_requests above the limit', async () => {
    const { app } = appWith({ limit: { limit: 1, windowMs: 60_000 } });
    await request(app).post('/api/sessions').send(start);

    const response = await request(app).post('/api/sessions').send(start);

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('too_many_requests');
  });
});

const signedIn = { Cookie: 'auth=valid' };

describe('GET /api/sessions/shortcuts', () => {
  it('counts Unknown and For Review Questions of a User', async () => {
    const response = await request(appWith().app)
      .get('/api/sessions/shortcuts')
      .set(signedIn);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      unknownCount: 1,
      forReviewCount: 1,
      hasProgress: true,
    });
  });

  it('says there is no progress for a User without answers', async () => {
    const { app } = appWith({ savedProgress: [] });

    const response = await request(app)
      .get('/api/sessions/shortcuts')
      .set(signedIn);

    expect(response.body).toEqual({
      unknownCount: 0,
      forReviewCount: 0,
      hasProgress: false,
    });
  });

  it('gives zeros to a Guest without reading progress', async () => {
    const { app, repository } = appWith();

    const response = await request(app).get('/api/sessions/shortcuts');

    expect(response.body).toEqual({
      unknownCount: 0,
      forReviewCount: 0,
      hasProgress: false,
    });
    expect(repository.listAllProgress).not.toHaveBeenCalled();
  });
});

describe('POST /api/sessions/shortcut', () => {
  const post = (app: ReturnType<typeof appWith>['app'], body: object) =>
    request(app).post('/api/sessions/shortcut').set(signedIn).send(body);

  it('warmup gives only Unknown Questions of a User in Self-Check', async () => {
    const response = await post(appWith().app, { kind: 'warmup' });

    expect(response.status).toBe(200);
    expect(ids(response.body)).toEqual(['unknown']);
    expect(response.body.questions[0]).toMatchObject({
      mode: 'self_check',
      status: 'unknown',
    });
    expect(response.body.questions[0]).not.toHaveProperty('options');
  });

  it('warmup gives all Unknown Questions when there are fewer than 5', async () => {
    const saved: QuestionProgressRow[] = [
      { questionId: 'known', status: 'unknown', statusUpdatedAt: daysAgo(1) },
      { questionId: 'new', status: 'unknown', statusUpdatedAt: daysAgo(1) },
    ];

    const response = await post(appWith({ savedProgress: saved }).app, {
      kind: 'warmup',
    });

    expect(ids(response.body).sort()).toEqual(['known', 'new']);
  });

  it('warmup takes random Questions when the User has no Unknown ones', async () => {
    const response = await post(appWith({ savedProgress: [] }).app, {
      kind: 'warmup',
    });

    expect(ids(response.body)).toEqual(['known', 'new', 'unknown', 'expired']);
  });

  it('warmup takes at most 5 random Questions for a Guest', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post('/api/sessions/shortcut')
      .send({ kind: 'warmup' });

    expect(response.status).toBe(200);
    expect(ids(response.body)).toHaveLength(4);
    expect(
      response.body.questions.every(
        (item: SessionQuestion) => item.status === 'new',
      ),
    ).toBe(true);
    expect(repository.listAllProgress).not.toHaveBeenCalled();
  });

  it('review gives only For Review Questions of a User', async () => {
    const response = await post(appWith().app, { kind: 'review' });

    expect(response.status).toBe(200);
    expect(ids(response.body)).toEqual(['expired']);
    expect(response.body.questions[0]).toMatchObject({
      mode: 'self_check',
      status: 'for_review',
    });
  });

  it('review answers not_found when nothing is due', async () => {
    const response = await post(appWith({ savedProgress: [] }).app, {
      kind: 'review',
    });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('review answers unauthorized for a Guest', async () => {
    const response = await request(appWith().app)
      .post('/api/sessions/shortcut')
      .send({ kind: 'review' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
  });

  it('answers validation_error for an unknown kind', async () => {
    const response = await post(appWith().app, { kind: 'exam' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });
});
