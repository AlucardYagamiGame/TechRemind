import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SeedValidationError,
  emailsToMarkVerified,
  parseSeed,
  planRetirement,
  resolveSeedAccounts,
  statusDateFromDaysAgo,
  toQuestionRow,
  toQuizOptionRows,
  toSeedUserRow,
  toTopicRows,
} from './seed-data.ts';

function validSeed() {
  return {
    topics: [
      {
        slug: 'js',
        name: { uk: 'JS', en: 'JS' },
        description: { uk: 'опис', en: 'desc' },
        quizEnabled: true,
      },
      {
        slug: 'http',
        name: { uk: 'HTTP', en: 'HTTP' },
        description: { uk: '', en: '' },
        quizEnabled: false,
      },
    ],
    questions: [
      {
        slug: 'q1',
        topicSlug: 'js',
        prompt: { uk: 'п', en: 'p' },
        answer: { uk: 'в', en: 'a' },
        quizOptions: [
          { uk: 'так', en: 'yes', isCorrect: true },
          { uk: 'ні', en: 'no', isCorrect: false },
        ],
        explanation: { uk: '', en: '' },
      },
      {
        slug: 'q2',
        topicSlug: 'http',
        prompt: { uk: 'п', en: 'p' },
        answer: { uk: 'в', en: 'a' },
        quizOptions: [],
        explanation: { uk: 'пояснення', en: 'explanation' },
      },
    ],
    sampleUsers: [
      {
        role: 'user',
        progress: [
          {
            topicSlug: 'js',
            questionSlug: 'q1',
            status: 'known',
            statusUpdatedDaysAgo: 2,
          },
        ],
      },
    ],
  };
}

describe('parseSeed', () => {
  it('accepts the real data/seed.json', () => {
    const file = fileURLToPath(
      new URL('../../../../data/seed.json', import.meta.url),
    );
    const seed = parseSeed(JSON.parse(readFileSync(file, 'utf8')));
    expect(seed.topics.length).toBeGreaterThan(0);
    expect(seed.questions.length).toBeGreaterThan(0);
  });

  it('accepts a valid seed', () => {
    expect(parseSeed(validSeed()).questions).toHaveLength(2);
  });

  it('rejects a wrong shape', () => {
    expect(() => parseSeed({ topics: 'x' })).toThrow(SeedValidationError);
  });

  it('rejects an empty prompt in one language', () => {
    const seed = validSeed();
    seed.questions[0].prompt.en = '  ';
    expect(() => parseSeed(seed)).toThrow(SeedValidationError);
  });

  it('rejects duplicate slugs', () => {
    const seed = validSeed();
    seed.topics.push({ ...seed.topics[0] });
    seed.questions.push({ ...seed.questions[1] });
    expect(() => parseSeed(seed)).toThrow(
      /duplicate topic slug "js"[\s\S]*duplicate question slug "q2"/,
    );
  });

  it('rejects a question of an unknown topic', () => {
    const seed = validSeed();
    seed.questions[1].topicSlug = 'nope';
    expect(() => parseSeed(seed)).toThrow(/unknown topic "nope"/);
  });

  it('requires at least 2 options and exactly one correct for quiz-enabled topics', () => {
    const fewOptions = validSeed();
    fewOptions.questions[0].quizOptions = [
      { uk: 'так', en: 'yes', isCorrect: true },
    ];
    expect(() => parseSeed(fewOptions)).toThrow(/at least 2 quiz options/);

    const twoCorrect = validSeed();
    twoCorrect.questions[0].quizOptions[1].isCorrect = true;
    expect(() => parseSeed(twoCorrect)).toThrow(/exactly one correct/);

    const noCorrect = validSeed();
    noCorrect.questions[0].quizOptions[0].isCorrect = false;
    expect(() => parseSeed(noCorrect)).toThrow(/exactly one correct/);
  });

  it('requires empty quiz options when quiz is disabled', () => {
    const seed = validSeed();
    seed.questions[1].quizOptions = [{ uk: 'так', en: 'yes', isCorrect: true }];
    expect(() => parseSeed(seed)).toThrow(/quiz disabled/);
  });

  it('rejects sample progress for an unknown or mismatched question and duplicates', () => {
    const unknown = validSeed();
    unknown.sampleUsers[0].progress[0].questionSlug = 'zzz';
    expect(() => parseSeed(unknown)).toThrow(/unknown question "zzz"/);

    const mismatch = validSeed();
    mismatch.sampleUsers[0].progress[0].topicSlug = 'http';
    expect(() => parseSeed(mismatch)).toThrow(/not in topic "http"/);

    const twice = validSeed();
    twice.sampleUsers[0].progress.push({ ...twice.sampleUsers[0].progress[0] });
    expect(() => parseSeed(twice)).toThrow(/twice/);
  });

  it('rejects an unknown progress status', () => {
    const seed = validSeed();
    seed.sampleUsers[0].progress[0].status = 'skipped';
    expect(() => parseSeed(seed)).toThrow(SeedValidationError);
  });
});

describe('mapping', () => {
  it('maps topics with their position and keeps an empty description as an empty string', () => {
    const rows = toTopicRows(parseSeed(validSeed()));
    expect(rows[0]).toMatchObject({
      slug: 'js',
      nameUk: 'JS',
      descriptionEn: 'desc',
      quizEnabled: true,
      sortOrder: 0,
    });
    expect(rows[1]).toMatchObject({
      slug: 'http',
      descriptionUk: '',
      descriptionEn: '',
      quizEnabled: false,
      sortOrder: 1,
    });
  });

  it('maps an empty explanation to null and a public question without owner', () => {
    const seed = parseSeed(validSeed());
    const empty = toQuestionRow(seed.questions[0], 'topic-id', 0);
    expect(empty).toMatchObject({
      explanationUk: null,
      explanationEn: null,
      visibility: 'public',
      ownerId: null,
    });
    const filled = toQuestionRow(seed.questions[1], 'topic-id', 1);
    expect(filled).toMatchObject({
      explanationUk: 'пояснення',
      explanationEn: 'explanation',
      sortOrder: 1,
    });
  });

  it('maps flat quiz options to text columns with their position', () => {
    const seed = parseSeed(validSeed());
    expect(toQuizOptionRows(seed.questions[0], 'q-id')).toEqual([
      {
        questionId: 'q-id',
        textUk: 'так',
        textEn: 'yes',
        isCorrect: true,
        position: 0,
      },
      {
        questionId: 'q-id',
        textUk: 'ні',
        textEn: 'no',
        isCorrect: false,
        position: 1,
      },
    ]);
    expect(toQuizOptionRows(seed.questions[1], 'q2-id')).toEqual([]);
  });
});

describe('statusDateFromDaysAgo', () => {
  it('subtracts whole 24-hour days', () => {
    const now = new Date('2026-11-29T12:00:00.000Z');
    expect(statusDateFromDaysAgo(now, 0).toISOString()).toBe(
      '2026-11-29T12:00:00.000Z',
    );
    expect(statusDateFromDaysAgo(now, 18).toISOString()).toBe(
      '2026-11-11T12:00:00.000Z',
    );
  });
});

describe('resolveSeedAccounts', () => {
  it('returns both accounts with a normalized email', () => {
    const { accounts, warnings } = resolveSeedAccounts(
      { email: ' Test.User@Example.com ', password: 'change-me-user-password' },
      { email: 'admin@example.com', password: 'change-me-admin-password' },
    );
    expect(warnings).toEqual([]);
    expect(accounts).toEqual([
      {
        email: 'test.user@example.com',
        password: 'change-me-user-password',
        role: 'user',
      },
      {
        email: 'admin@example.com',
        password: 'change-me-admin-password',
        role: 'admin',
      },
    ]);
  });

  it('skips a missing pair with a warning and keeps the other account', () => {
    const { accounts, warnings } = resolveSeedAccounts(
      { email: undefined, password: undefined },
      { email: 'admin@example.com', password: 'change-me-admin-password' },
    );
    expect(accounts.map((account) => account.role)).toEqual(['admin']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('SEED_USER_EMAIL');
  });

  it('skips a pair with only one value set', () => {
    const { accounts, warnings } = resolveSeedAccounts(
      { email: 'test.user@example.com', password: undefined },
      { email: undefined, password: undefined },
    );
    expect(accounts).toEqual([]);
    expect(warnings).toHaveLength(2);
  });

  it('skips an invalid email, a bad password length and a repeated email', () => {
    const { accounts, warnings } = resolveSeedAccounts(
      { email: 'not-an-email', password: 'change-me-user-password' },
      { email: 'admin@example.com', password: 'short' },
    );
    expect(accounts).toEqual([]);
    expect(warnings).toHaveLength(2);

    const repeated = resolveSeedAccounts(
      { email: 'same@example.com', password: 'change-me-user-password' },
      { email: 'SAME@example.com', password: 'change-me-admin-password' },
    );
    expect(repeated.accounts).toHaveLength(1);
    expect(repeated.warnings).toHaveLength(1);
  });
});

describe('planRetirement', () => {
  const retiredAt = new Date('2026-11-01T00:00:00.000Z');

  it('retires rows missing from the seed that are not retired yet', () => {
    const plan = planRetirement(
      [
        { slug: 'a', retiredAt: null },
        { slug: 'b', retiredAt: null },
      ],
      ['a'],
    );
    expect(plan).toEqual({ retire: ['b'], unretire: [] });
  });

  it('does not retire a row twice (keeps the first date)', () => {
    expect(planRetirement([{ slug: 'b', retiredAt }], [])).toEqual({
      retire: [],
      unretire: [],
    });
  });

  it('brings back a retired row that is in the seed again', () => {
    expect(planRetirement([{ slug: 'a', retiredAt }], ['a'])).toEqual({
      retire: [],
      unretire: ['a'],
    });
  });

  it('does nothing when the database and the seed agree, or the database is empty', () => {
    expect(planRetirement([{ slug: 'a', retiredAt: null }], ['a'])).toEqual({
      retire: [],
      unretire: [],
    });
    expect(planRetirement([], ['a'])).toEqual({ retire: [], unretire: [] });
  });
});

describe('seeded accounts are verified', () => {
  const now = new Date('2026-11-29T12:00:00.000Z');
  const user = {
    email: 'test.user@example.com',
    password: 'change-me-user-password',
    role: 'user',
  } as const;
  const admin = {
    email: 'admin@example.com',
    password: 'change-me-admin-password',
    role: 'admin',
  } as const;

  it('creates a new account with emailVerifiedAt = now and keeps its role', () => {
    expect(toSeedUserRow(user, 'hash-1', now)).toEqual({
      email: 'test.user@example.com',
      passwordHash: 'hash-1',
      role: 'user',
      emailVerifiedAt: now,
    });
    expect(toSeedUserRow(admin, 'hash-2', now).role).toBe('admin');
  });

  it('marks an existing seeded account with an empty emailVerifiedAt as verified', () => {
    const existing = [
      { email: 'test.user@example.com', emailVerifiedAt: null },
    ];
    expect(emailsToMarkVerified([user, admin], existing)).toEqual([
      'test.user@example.com',
    ]);
  });

  it('leaves an account that is already verified alone (it keeps its date)', () => {
    const existing = [
      {
        email: 'admin@example.com',
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ];
    expect(emailsToMarkVerified([user, admin], existing)).toEqual([]);
  });

  it('ignores accounts that do not exist and emails that are not seeded accounts', () => {
    expect(emailsToMarkVerified([user, admin], [])).toEqual([]);
    expect(
      emailsToMarkVerified(
        [user],
        [{ email: 'stranger@example.com', emailVerifiedAt: null }],
      ),
    ).toEqual([]);
  });
});
