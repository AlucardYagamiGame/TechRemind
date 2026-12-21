import { DrizzleQueryError } from 'drizzle-orm/errors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeError, logError } from './safe-error-log.ts';

const passwordHash =
  '$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNo';
const tokenHash = 'f'.repeat(64);
const email = 'person@example.com';
const sql =
  'insert into "users" ("id", "email", "password_hash") values (default, $1, $2) returning "id"';

function pgError() {
  return Object.assign(
    new Error(
      'duplicate key value violates unique constraint "users_email_unique"',
    ),
    {
      name: 'error',
      code: '23505',
      constraint: 'users_email_unique',
      table: 'users',
      detail: `Key (email)=(${email}) already exists.`,
    },
  );
}

function drizzleError() {
  return new DrizzleQueryError(
    sql,
    [email, passwordHash, tokenHash],
    pgError(),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('describeError', () => {
  it('shows the class, the SQL without values and the pg code of a DrizzleQueryError', () => {
    const text = describeError(drizzleError());
    expect(text).toContain('DrizzleQueryError');
    expect(text).toContain('insert into "users"');
    expect(text).toContain('$1, $2');
    expect(text).toContain('code: 23505');
    expect(text).toContain('constraint: users_email_unique');
    expect(text).toContain('duplicate key value violates unique constraint');
  });

  it('never contains the parameters, the password hash, the token hash, the email or the pg detail', () => {
    const error = drizzleError();
    expect(error.message).toContain(passwordHash);
    expect(error.stack).toContain(email);

    const text = describeError(error);
    expect(text).not.toContain(passwordHash);
    expect(text).not.toContain(tokenHash);
    expect(text).not.toContain(email);
    expect(text).not.toContain('params');
    expect(text).not.toContain('already exists');
  });
});

describe('logError', () => {
  it('writes one console.error call whose arguments hold no secret', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logError('Database setup failed', drizzleError());

    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toMatch(
      /^Database setup failed: DrizzleQueryError/,
    );
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of [passwordHash, tokenHash, email])
      expect(logged).not.toContain(secret);
  });
});
