import { DrizzleQueryError } from 'drizzle-orm/errors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeError, logError } from './safe-error-log.ts';

const passwordHash = '$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNo';
const tokenHash = 'f'.repeat(64);
const email = 'person@example.com';
const sql = 'insert into "users" ("id", "email", "password_hash") values (default, $1, $2) returning "id"';

// What pg throws for a duplicate email: `detail` holds the value.
function pgError() {
  return Object.assign(new Error('duplicate key value violates unique constraint "users_email_unique"'), {
    name: 'error',
    code: '23505',
    constraint: 'users_email_unique',
    table: 'users',
    detail: `Key (email)=(${email}) already exists.`,
  });
}

function drizzleError() {
  return new DrizzleQueryError(sql, [email, passwordHash, tokenHash], pgError());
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
    // Guard: the raw error really does carry them (so the test would fail without the sanitizing).
    expect(error.message).toContain(passwordHash);
    expect(error.stack).toContain(email);

    const text = describeError(error);
    expect(text).not.toContain(passwordHash);
    expect(text).not.toContain(tokenHash);
    expect(text).not.toContain(email);
    expect(text).not.toContain('params');
    expect(text).not.toContain('already exists');
  });

  it('keeps stack frames for debugging but not the stack header', () => {
    const text = describeError(drizzleError());
    expect(text).toMatch(/\n {2}at /);
    expect(text).not.toContain('Failed query');
  });

  it('works for a DrizzleQueryError-like object that only has query, params and cause', () => {
    const like = Object.assign(new Error(`Failed query: ${sql}\nparams: ${email},${passwordHash}`), {
      query: sql,
      params: [email, passwordHash],
    });
    const text = describeError(like);
    expect(text).toContain('insert into "users"');
    expect(text).not.toContain(email);
    expect(text).not.toContain(passwordHash);
  });

  it('describes an ordinary error by class and message', () => {
    expect(describeError(new TypeError('x is not a function'))).toMatch(/^TypeError, message: x is not a function/);
  });

  it('follows the cause of an ordinary error', () => {
    const text = describeError(new Error('outer', { cause: new Error('inner') }));
    expect(text).toContain('message: outer');
    expect(text).toContain('cause: [Error, message: inner]');
  });

  it('stops following a cause chain after a few levels (also a circular one)', () => {
    const loop = new Error('loop');
    loop.cause = loop;
    expect(describeError(loop).match(/message: loop/g)).toHaveLength(3);
  });

  it('keeps long text short', () => {
    const text = describeError(new Error('x'.repeat(5000)));
    expect(text.length).toBeLessThan(1000);
  });

  it('does not print a value that is not an Error', () => {
    expect(describeError(`secret ${passwordHash}`)).toBe('non-Error value (string)');
    expect(describeError({ params: [email] })).toBe('non-Error value (object)');
    expect(describeError(undefined)).toBe('non-Error value (undefined)');
  });
});

describe('logError', () => {
  it('writes one console.error call whose arguments hold no secret', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logError('Database setup failed', drizzleError());

    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toMatch(/^Database setup failed: DrizzleQueryError/);
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of [passwordHash, tokenHash, email]) expect(logged).not.toContain(secret);
  });
});
