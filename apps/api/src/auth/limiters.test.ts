// The limiters run in tiny Express apps with the real error middleware and a fake clock (only `Date` is faked,
// the library checks window ends with Date.now()). Client addresses are set with X-Forwarded-For (trust proxy).
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits, type RateLimitValues } from '../config/rate-limits.ts';
import { errorMiddleware } from '../http/error-middleware.ts';
import { AppError } from '../http/errors.ts';
import { createLimiters, loginKey, markLoginFailure, type Limiters } from './limiters.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const startTime = new Date('2026-11-29T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function advance(ms: number) {
  vi.setSystemTime(new Date(Date.now() + ms));
}

// The refusing response is sent by the limiter and the counter is corrected after the response has finished.
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

const ipA = '203.0.113.7';
const ipB = '203.0.113.8';

// ---------- login ----------

const unverifiedEmails = new Set(['new@example.com']);

function createLoginApp(limiters: Limiters) {
  const handler = vi.fn();
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  app.post('/login', limiters.loginFailed, limiters.loginNotVerified, (req, res, next) => {
    handler();
    const { email, password } = req.body as { email: string; password: string };
    if (password === 'boom') {
      next(new Error('database down'));
      return;
    }
    if (password !== 'right') {
      markLoginFailure(res, 'invalid_credentials');
      next(new AppError('invalid_credentials', 'Invalid email or password'));
      return;
    }
    if (unverifiedEmails.has(email.trim().toLowerCase())) {
      markLoginFailure(res, 'email_not_verified');
      next(new AppError('email_not_verified', 'Email is not verified'));
      return;
    }
    res.json({ ok: true });
  });
  app.use(errorMiddleware);
  return { app, handler };
}

async function login(app: express.Express, email: string, password: string, ip = ipA) {
  const response = await request(app).post('/login').set('X-Forwarded-For', ip).send({ email, password });
  await settle();
  return response;
}

async function codeOf(promise: Promise<request.Response>): Promise<string> {
  const response = await promise;
  return response.status === 200 ? 'ok' : (response.body.error.code as string);
}

describe('login limiters (real values 5 and 3 per 15 minutes)', () => {
  it('uses the values from config/rate-limits.ts by default', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('invalid_credentials');
    }
    expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('too_many_attempts');
    expect(rateLimits.loginFailed.limit).toBe(5);
  });

  it('refuses the 6th attempt after 5 failures, even with the correct password', async () => {
    const { app, handler } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('invalid_credentials');
    }
    const refused = await login(app, 'a@example.com', 'right');
    expect(refused.status).toBe(429);
    expect(refused.body).toEqual({ error: { code: 'too_many_attempts', message: 'Too many attempts, try again later' } });
    expect(refused.headers['retry-after']).toBeDefined();
    expect(handler).toHaveBeenCalledTimes(5);
  });

  it('counts a mix of wrong passwords and not-verified refusals together: 5 of any mix refuse the 6th', async () => {
    const { app } = createLoginApp(createLimiters());
    for (const password of ['wrong', 'right', 'wrong', 'right', 'wrong']) {
      // 'right' on the unverified account is email_not_verified (2 of them, below its own limit of 3)
      await login(app, 'new@example.com', password);
    }
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');
  });

  it('refuses the 4th email_not_verified after 3 (limit 3)', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('email_not_verified');
    }
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');
  });

  it('refuses the next attempt after 3 wrong passwords + 2 email_not_verified', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 3; attempt++) await login(app, 'new@example.com', 'wrong');
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('email_not_verified');
    }
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');
  });

  it('still answers email_not_verified after 2 email_not_verified and then the correct password', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 2; attempt++) await login(app, 'new@example.com', 'right');
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('email_not_verified');
  });

  it('does not count successful logins', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 4; attempt++) await login(app, 'a@example.com', 'wrong');
    for (let attempt = 0; attempt < 20; attempt++) {
      expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('ok');
    }
    // 4 failures so far: the 5th failure is still checked, the 6th attempt is refused.
    expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('invalid_credentials');
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('too_many_attempts');
  });

  it('does not count refusals made by a limiter (429)', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    const key = loginKey(ipA, 'new@example.com');
    for (let attempt = 0; attempt < 3; attempt++) await login(app, 'new@example.com', 'right');
    // The 4th is refused by loginNotVerified and 5 more are refused too.
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');
    }
    await settle();
    expect((await limiters.loginFailed.getKey(key))?.totalHits).toBe(3);
    expect((await limiters.loginNotVerified.getKey(key))?.totalHits).toBe(3);
  });

  it('does not count an unexpected server error', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let attempt = 0; attempt < 10; attempt++) {
      expect(await codeOf(login(app, 'a@example.com', 'boom'))).toBe('internal_error');
    }
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('ok');
  });

  it('checks normally again when the 15-minute window has ended', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 5; attempt++) await login(app, 'a@example.com', 'wrong');
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('too_many_attempts');
    advance(15 * MINUTE - SECOND);
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('too_many_attempts');
    advance(SECOND);
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('ok');
  });

  it('keeps separate counters per IP and per email, and ignores case and spaces in the email', async () => {
    const { app } = createLoginApp(createLimiters());
    for (const email of ['a@example.com', ' A@Example.COM ', 'a@EXAMPLE.com', 'a@example.com', 'A@example.com']) {
      await login(app, email, 'wrong');
    }
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('too_many_attempts');
    expect(await codeOf(login(app, 'b@example.com', 'right'))).toBe('ok');
    expect(await codeOf(login(app, 'a@example.com', 'right', ipB))).toBe('ok');
  });

  it('puts IPv6 addresses of the same network on one key', async () => {
    const { app } = createLoginApp(createLimiters());
    for (let attempt = 0; attempt < 5; attempt++) {
      await login(app, 'a@example.com', 'wrong', `2001:db8:1:2::${attempt + 1}`);
    }
    expect(await codeOf(login(app, 'a@example.com', 'right', '2001:db8:1:2::ffff'))).toBe('too_many_attempts');
    expect(await codeOf(login(app, 'a@example.com', 'right', '2001:db8:9:9::1'))).toBe('ok');
  });

  describe('with small values', () => {
    const small: RateLimitValues = {
      ...rateLimits,
      loginFailed: { limit: 2, windowMs: 10 * SECOND },
      loginNotVerified: { limit: 1, windowMs: 10 * SECOND },
    };

    it('follows the configured numbers', async () => {
      const { app } = createLoginApp(createLimiters(small));
      expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('email_not_verified');
      expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');
      expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('invalid_credentials');
      expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('invalid_credentials');
      expect(await codeOf(login(app, 'a@example.com', 'wrong'))).toBe('too_many_attempts');
      advance(10 * SECOND);
      expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('ok');
    });
  });
});

describe('resetLoginCounters', () => {
  it('lets the same IP and email log in again after 5 failures', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    for (let attempt = 0; attempt < 5; attempt++) await login(app, 'a@example.com', 'wrong');
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('too_many_attempts');

    await limiters.resetLoginCounters(ipA, ' A@Example.com ');
    expect(await codeOf(login(app, 'a@example.com', 'right'))).toBe('ok');
  });

  it('also resets the not-verified counter', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    for (let attempt = 0; attempt < 3; attempt++) await login(app, 'new@example.com', 'right');
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('too_many_attempts');

    await limiters.resetLoginCounters(ipA, 'new@example.com');
    expect(await codeOf(login(app, 'new@example.com', 'right'))).toBe('email_not_verified');
  });

  it('does not reset the counters of another IP address or another email', async () => {
    const limiters = createLimiters();
    const { app } = createLoginApp(limiters);
    for (const ip of [ipA, ipB]) {
      for (let attempt = 0; attempt < 5; attempt++) await login(app, 'a@example.com', 'wrong', ip);
    }
    for (let attempt = 0; attempt < 5; attempt++) await login(app, 'b@example.com', 'wrong', ipA);

    await limiters.resetLoginCounters(ipA, 'a@example.com');

    expect(await codeOf(login(app, 'a@example.com', 'right', ipA))).toBe('ok');
    expect(await codeOf(login(app, 'a@example.com', 'right', ipB))).toBe('too_many_attempts');
    expect(await codeOf(login(app, 'b@example.com', 'right', ipA))).toBe('too_many_attempts');
  });

  it('does nothing for a key without counters', async () => {
    await expect(createLimiters().resetLoginCounters('198.51.100.1', 'nobody@example.com')).resolves.toBeUndefined();
  });
});

describe('loginKey', () => {
  it('is the IP (IPv4-mapped IPv6 as IPv4) and the normalized email', () => {
    expect(loginKey('203.0.113.7', ' A@Example.com ')).toBe('203.0.113.7|a@example.com');
    expect(loginKey('::ffff:203.0.113.7', 'a@example.com')).toBe('203.0.113.7|a@example.com');
    expect(loginKey(undefined, 'a@example.com')).toBe('unknown|a@example.com');
  });
});

// ---------- register and resend (email limiters) ----------

function createEmailApp(limiters: Limiters) {
  const reached: string[] = [];
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  const handler: express.RequestHandler = (req, res) => {
    const { status = 201 } = req.body as { status?: number };
    reached.push(req.path);
    res.status(status).json({ ok: status < 400 });
  };
  // The SAME limiter instances on both routes.
  app.post('/register', ...limiters.emailLimiters, handler);
  app.post('/resend', ...limiters.emailLimiters, handler);
  app.use(errorMiddleware);
  return { app, reached };
}

async function send(app: express.Express, path: '/register' | '/resend', email: string, ip = ipA, status?: number) {
  const response = await request(app).post(path).set('X-Forwarded-For', ip).send({ email, status });
  await settle();
  return response;
}

describe('email limiters (real values: 1 per 60 s, 5 per hour per email, 5 per hour per IP)', () => {
  it('lets the first request pass and refuses the 2nd within 60 seconds', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
    advance(59 * SECOND);
    const refused = await send(app, '/register', 'a@example.com');
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(reached).toHaveLength(1);
  });

  it('accepts the next request when the 60 seconds have passed', async () => {
    const { app } = createEmailApp(createLimiters());
    await send(app, '/register', 'a@example.com');
    advance(59 * SECOND);
    expect((await send(app, '/register', 'a@example.com')).status).toBe(429);
    advance(SECOND);
    expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
  });

  it('does not delay other emails or other IP addresses because of the cooldown', async () => {
    const { app } = createEmailApp(createLimiters());
    await send(app, '/register', 'a@example.com');
    expect((await send(app, '/register', 'b@example.com')).status).toBe(201);
  });

  it('allows 5 per hour per email and refuses the 6th, until the hour has ended', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    for (let index = 1; index <= 5; index++) {
      expect((await send(app, '/register', 'a@example.com', `203.0.113.${index}`)).status).toBe(201);
      advance(61 * SECOND);
    }
    // The 6th is 305 seconds after the 1st: the hour limit refuses it, the 60 second one would not.
    const sixth = await send(app, '/register', 'a@example.com', '203.0.113.99');
    expect(sixth.status).toBe(429);
    expect(reached).toHaveLength(5);

    advance(HOUR - 305 * SECOND - SECOND); // 1 second before the hour ends
    expect((await send(app, '/register', 'a@example.com', '203.0.113.99')).status).toBe(429);
    advance(SECOND);
    expect((await send(app, '/register', 'a@example.com', '203.0.113.99')).status).toBe(201);
  });

  it('allows 5 per hour per IP (different emails) and refuses the 6th; another IP is not affected', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    for (let index = 1; index <= 5; index++) {
      expect((await send(app, '/register', `user${index}@example.com`)).status).toBe(201);
    }
    const sixth = await send(app, '/register', 'user6@example.com');
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('too_many_attempts');
    expect(reached).toHaveLength(5);
    expect((await send(app, '/register', 'user6@example.com', ipB)).status).toBe(201);

    advance(HOUR);
    expect((await send(app, '/register', 'user7@example.com')).status).toBe(201);
  });

  it('shares the counters between register and resend', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
    // Resend within 60 seconds of the registration is refused (shared cooldown).
    expect((await send(app, '/resend', 'a@example.com')).status).toBe(429);
    advance(61 * SECOND);
    expect((await send(app, '/resend', 'a@example.com')).status).toBe(201);
    advance(61 * SECOND);
    expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
    expect(reached).toEqual(['/register', '/resend', '/register']);
  });

  it('shares the per-IP hour counter between register and resend', async () => {
    const { app } = createEmailApp(createLimiters());
    for (let index = 1; index <= 3; index++) await send(app, '/register', `r${index}@example.com`);
    for (let index = 1; index <= 2; index++) await send(app, '/resend', `s${index}@example.com`);
    expect((await send(app, '/resend', 'x@example.com')).status).toBe(429);
    expect((await send(app, '/register', 'y@example.com')).status).toBe(429);
  });

  it('counts a request that ends in 409, so the limit does not show which emails exist', async () => {
    const limiters = createLimiters();
    const { app } = createEmailApp(limiters);
    expect((await send(app, '/register', 'a@example.com', ipA, 409)).status).toBe(409);
    expect((await send(app, '/register', 'a@example.com', ipA, 201)).status).toBe(429); // cooldown
    expect((await limiters.emailPerEmailCooldown.getKey('a@example.com'))?.totalHits).toBe(1);
    expect((await limiters.emailPerEmailHour.getKey('a@example.com'))?.totalHits).toBe(1);
    expect((await limiters.emailPerIpHour.getKey(ipA))?.totalHits).toBe(1);
  });

  it('does not count a request that ends in 502 or 503: Resend email works at once afterwards', async () => {
    const limiters = createLimiters();
    const { app } = createEmailApp(limiters);
    // No advance() between the requests: the 60 second limit would refuse the 2nd request if the 1st was counted.
    expect((await send(app, '/register', 'a@example.com', ipA, 502)).status).toBe(502);
    expect((await send(app, '/resend', 'a@example.com', ipA, 502)).status).toBe(502);
    expect((await send(app, '/resend', 'a@example.com', ipA, 503)).status).toBe(503);
    expect((await limiters.emailPerEmailCooldown.getKey('a@example.com'))?.totalHits).toBe(0);
    expect((await limiters.emailPerEmailHour.getKey('a@example.com'))?.totalHits).toBe(0);
    expect((await limiters.emailPerIpHour.getKey(ipA))?.totalHits).toBe(0);

    // A success is counted as before: the next click within 60 seconds is refused.
    expect((await send(app, '/resend', 'a@example.com', ipA, 204)).status).toBe(204);
    expect((await send(app, '/resend', 'a@example.com', ipA, 204)).status).toBe(429);
    expect((await limiters.emailPerEmailCooldown.getKey('a@example.com'))?.totalHits).toBe(1);
    expect((await limiters.emailPerEmailHour.getKey('a@example.com'))?.totalHits).toBe(1);
    expect((await limiters.emailPerIpHour.getKey(ipA))?.totalHits).toBe(1);
  });

  it('6 failed sends (502 and 503) do not use up the hourly limits of the email or the IP address', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    for (let index = 0; index < 6; index++) {
      const status = index % 2 === 0 ? 502 : 503;
      expect((await send(app, '/resend', 'a@example.com', ipA, status)).status).toBe(status);
    }
    // 5 per hour per email and 5 per hour per IP are still free: 5 successes in a row (a minute apart) pass.
    for (let index = 0; index < 5; index++) {
      expect((await send(app, '/resend', 'a@example.com', ipA, 204)).status).toBe(204);
      advance(61 * SECOND);
    }
    expect(reached).toHaveLength(11);
    // Now the hour limits are used up by the 5 successes (and only by them).
    expect((await send(app, '/resend', 'a@example.com', ipA, 204)).status).toBe(429);
    expect((await send(app, '/resend', 'b@example.com', ipA, 204)).status).toBe(429);
  });

  it('a 502 does not hide a limit that is already reached: the refusal comes first', async () => {
    const { app, reached } = createEmailApp(createLimiters());
    expect((await send(app, '/resend', 'a@example.com', ipA, 204)).status).toBe(204);
    const refused = await send(app, '/resend', 'a@example.com', ipA, 502);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(reached).toHaveLength(1);
  });

  it('ignores case and spaces in the email', async () => {
    const { app } = createEmailApp(createLimiters());
    await send(app, '/register', 'a@example.com');
    expect((await send(app, '/register', '  A@Example.COM ')).status).toBe(429);
  });

  it('does not count a request that a limiter refused, in any of the limiters', async () => {
    const limiters = createLimiters({
      ...rateLimits,
      emailPerIpHour: { limit: 2, windowMs: HOUR },
    });
    const { app } = createEmailApp(limiters);
    await send(app, '/register', 'one@example.com');
    await send(app, '/register', 'two@example.com');
    // Refused by the per-IP limiter, after it passed the cooldown and the per-email hour limiter.
    expect((await send(app, '/register', 'three@example.com')).status).toBe(429);
    expect((await send(app, '/register', 'three@example.com')).status).toBe(429);
    await settle();

    const ip = '203.0.113.7';
    expect((await limiters.emailPerIpHour.getKey(ip))?.totalHits).toBe(2);
    expect((await limiters.emailPerEmailCooldown.getKey('three@example.com'))?.totalHits).toBe(0);
    expect((await limiters.emailPerEmailHour.getKey('three@example.com'))?.totalHits).toBe(0);
    expect((await limiters.emailPerEmailHour.getKey('one@example.com'))?.totalHits).toBe(1);
  });

  describe('with small values', () => {
    const small: RateLimitValues = {
      ...rateLimits,
      emailPerEmailCooldown: { limit: 1, windowMs: 5 * SECOND },
      emailPerEmailHour: { limit: 2, windowMs: 30 * SECOND },
      emailPerIpHour: { limit: 3, windowMs: 30 * SECOND },
    };

    it('follows the configured numbers', async () => {
      const { app } = createEmailApp(createLimiters(small));
      expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
      expect((await send(app, '/register', 'a@example.com')).status).toBe(429); // cooldown
      advance(5 * SECOND);
      expect((await send(app, '/resend', 'a@example.com')).status).toBe(201);
      advance(5 * SECOND);
      expect((await send(app, '/register', 'a@example.com')).status).toBe(429); // 3rd for this email
      expect((await send(app, '/register', 'b@example.com')).status).toBe(201); // 3rd for this IP
      expect((await send(app, '/register', 'c@example.com')).status).toBe(429);
      advance(30 * SECOND);
      expect((await send(app, '/register', 'a@example.com')).status).toBe(201);
    });
  });
});
