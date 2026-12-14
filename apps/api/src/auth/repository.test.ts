import { describe, expect, it } from 'vitest';
import type { Db } from '../db/client.ts';
import { AppError } from '../http/errors.ts';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import {
  createAuthRepository,
  type VerifyAndStartSessionInput,
} from './repository.ts';
import { createVerificationRepository } from './verification-repository.ts';

const now = new Date('2026-11-29T10:00:00.000Z');
const expiresAt = new Date('2026-12-29T10:00:00.000Z');

function step(query: RecordedQuery): string {
  const text = query.text;
  if (text === 'begin' || text === 'commit' || text === 'rollback') return text;
  const table =
    /^(?:insert into|update|delete from) "(\w+)"/.exec(text)?.[1] ??
    /from "(\w+)"/.exec(text)?.[1];
  return `${text.split(' ')[0]} ${table}`;
}

const steps = (queries: RecordedQuery[]) => queries.map(step);

describe('createUnverifiedUser', () => {
  it('inserts an Unverified account: role user, no verification date, a conflict on the email does nothing', async () => {
    const { db, queries } = createRecordingDb([['user-1']]);
    const created = await createAuthRepository(db).createUnverifiedUser({
      email: 'a@example.com',
      passwordHash: 'hash-1',
    });

    expect(created).toEqual({ id: 'user-1' });
    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(step({ text, params })).toBe('insert users');
    expect(text).toMatch(/on conflict \("email"\) do nothing/);
    expect(text).toContain('returning "id"');
    expect(params).toEqual(['a@example.com', 'hash-1', 'user', null]);
  });

  it('gives undefined when the email already exists (the insert returned no row)', async () => {
    const { db } = createRecordingDb([]);
    expect(
      await createAuthRepository(db).createUnverifiedUser({
        email: 'a@example.com',
        passwordHash: 'h',
      }),
    ).toBeUndefined();
  });
});

describe('replacePasswordOfUnverified', () => {
  it('changes only the password and only while email_verified_at is null', async () => {
    const { db, queries } = createRecordingDb([['user-1']]);
    const changed = await createAuthRepository(db).replacePasswordOfUnverified(
      'user-1',
      'new-hash',
    );

    expect(changed).toBe(true);
    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(step({ text, params })).toBe('update users');
    expect(text).toMatch(/^update "users" set "password_hash" = \$1 where/);
    expect(text).toMatch(
      /"users"\."id" = \$2 and "users"\."email_verified_at" is null/,
    );
    expect(params).toEqual(['new-hash', 'user-1']);
  });

  it('gives false when no row was changed (the account became verified in the meantime)', async () => {
    const { db } = createRecordingDb([]);
    expect(
      await createAuthRepository(db).replacePasswordOfUnverified(
        'user-1',
        'new-hash',
      ),
    ).toBe(false);
  });
});

describe('findSession', () => {
  it('joins the User and maps the row', async () => {
    const { db, queries } = createRecordingDb([
      ['hash', 'user-1', expiresAt.toISOString(), 'a@example.com', 'user'],
    ]);
    const session = await createAuthRepository(db).findSession('hash');

    expect(session).toEqual({
      id: 'hash',
      userId: 'user-1',
      expiresAt,
      user: { email: 'a@example.com', role: 'user' },
    });
    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /from "auth_sessions" inner join "users" on "users"\."id" = "auth_sessions"\."user_id"/,
    );
    expect(text).toMatch(/where "auth_sessions"\."id" = \$1/);
    expect(params).toEqual(['hash']);
    expect(text).not.toContain('password_hash');
  });

  it('gives undefined for an unknown id', async () => {
    const { db } = createRecordingDb([]);
    expect(
      await createAuthRepository(db).findSession('missing'),
    ).toBeUndefined();
  });
});

describe('verifyEmailAndStartSession', () => {
  const session = { id: 'session-hash', userId: 'user-1', expiresAt };

  function input(
    db: Db,
    overrides: Partial<VerifyAndStartSessionInput> = {},
  ): VerifyAndStartSessionInput {
    return {
      userId: 'user-1',
      now,
      session,
      claimToken: async (executor) => {
        await createVerificationRepository(db).claimToken(
          'token-hash',
          now,
          executor,
        );
      },
      ...overrides,
    };
  }

  function answers(query: RecordedQuery): unknown[][] {
    const kind = step(query);
    if (kind === 'update email_verification_tokens') return [['token-hash']];
    if (kind === 'select users') return [['a@example.com', 'user']];
    return [];
  }

  it('claims the token, sets emailVerifiedAt, reads the User and inserts the session in ONE transaction', async () => {
    const { db, queries } = createRecordingDb(answers);
    const user = await createAuthRepository(db).verifyEmailAndStartSession(
      input(db),
    );

    expect(user).toEqual({ email: 'a@example.com', role: 'user' });
    expect(steps(queries)).toEqual([
      'begin',
      'update email_verification_tokens',
      'update users',
      'select users',
      'insert auth_sessions',
      'commit',
    ]);
  });

  it('sets emailVerifiedAt to the given time and keeps an existing value (where email_verified_at is null)', async () => {
    const { db, queries } = createRecordingDb(answers);
    await createAuthRepository(db).verifyEmailAndStartSession(input(db));

    const update = queries.find(
      (query) => step(query) === 'update users',
    ) as RecordedQuery;
    expect(update.text).toMatch(
      /^update "users" set "email_verified_at" = \$1 where/,
    );
    expect(update.text).toMatch(
      /"users"\."id" = \$2 and "users"\."email_verified_at" is null/,
    );
    expect(update.params).toEqual([now.toISOString(), 'user-1']);
  });

  it('claims with an atomic "used_at is null" update and stores the session with the hash as id', async () => {
    const { db, queries } = createRecordingDb(answers);
    await createAuthRepository(db).verifyEmailAndStartSession(input(db));

    const claim = queries.find(
      (query) => step(query) === 'update email_verification_tokens',
    ) as RecordedQuery;
    expect(claim.text).toMatch(/"used_at" is null/);
    expect(claim.params).toContain('token-hash');
    const insert = queries.find(
      (query) => step(query) === 'insert auth_sessions',
    ) as RecordedQuery;
    expect(insert.params).toEqual([
      'session-hash',
      'user-1',
      expiresAt.toISOString(),
    ]);
  });

  it('rolls everything back when inserting the session fails after the claim', async () => {
    const failure = new Error('connection lost');
    const { db, queries } = createRecordingDb((query) => {
      if (step(query) === 'insert auth_sessions') throw failure;
      return answers(query);
    });

    await expect(
      createAuthRepository(db).verifyEmailAndStartSession(input(db)),
    ).rejects.toMatchObject({ cause: failure });

    const done = steps(queries);
    expect(done).toEqual([
      'begin',
      'update email_verification_tokens',
      'update users',
      'select users',
      'insert auth_sessions',
      'rollback',
    ]);
  });

  it('rolls back and changes nothing else when the claim fails (somebody else used the link first)', async () => {
    const { db, queries } = createRecordingDb(answers);
    const lost = new AppError(
      'invalid_or_expired_link',
      'The link is invalid or has expired',
    );
    const claimToken = () => Promise.reject(lost);

    await expect(
      createAuthRepository(db).verifyEmailAndStartSession(
        input(db, { claimToken }),
      ),
    ).rejects.toBe(lost);

    expect(steps(queries)).toEqual(['begin', 'rollback']);
  });

  it('rolls back without a session when the User row is missing', async () => {
    const { db, queries } = createRecordingDb((query) =>
      step(query) === 'select users' ? [] : answers(query),
    );

    const error = await createAuthRepository(db)
      .verifyEmailAndStartSession(input(db))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('invalid_or_expired_link');
    expect(steps(queries)).toEqual([
      'begin',
      'update email_verification_tokens',
      'update users',
      'select users',
      'rollback',
    ]);
  });
});

describe('completeRegistration', () => {
  const input = {
    email: 'a@example.com',
    passwordHash: 'hash-1',
    now,
    session: { id: 'session-hash', expiresAt },
    claimCode: () => Promise.resolve(),
  };

  it('upserts a verified User and inserts the session in ONE transaction', async () => {
    const { db, queries } = createRecordingDb((query) =>
      step(query) === 'insert users'
        ? [['user-1', 'a@example.com', 'user']]
        : [],
    );
    const user = await createAuthRepository(db).completeRegistration(input);

    expect(user).toEqual({ email: 'a@example.com', role: 'user' });
    expect(steps(queries)).toEqual([
      'begin',
      'insert users',
      'insert auth_sessions',
      'commit',
    ]);
    expect(queries[1]?.text).toMatch(
      /on conflict \("email"\) do update set "password_hash" = \$\d, "email_verified_at" = \$\d where "users"\."email_verified_at" is null/,
    );
  });

  it('rolls back with email_taken when the email is verified already', async () => {
    const { db, queries } = createRecordingDb([]);

    await expect(
      createAuthRepository(db).completeRegistration(input),
    ).rejects.toMatchObject({ code: 'email_taken' });
    expect(steps(queries)).toEqual(['begin', 'insert users', 'rollback']);
  });

  it('writes nothing when the code cannot be claimed', async () => {
    const { db, queries } = createRecordingDb([]);
    const lost = new Error('used');

    await expect(
      createAuthRepository(db).completeRegistration({
        ...input,
        claimCode: () => Promise.reject(lost),
      }),
    ).rejects.toBe(lost);
    expect(steps(queries)).toEqual(['begin', 'rollback']);
  });
});
