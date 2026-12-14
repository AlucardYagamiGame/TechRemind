import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createAuthRepository } from './repository.ts';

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
