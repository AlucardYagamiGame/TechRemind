import { DrizzleQueryError } from 'drizzle-orm/errors';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiNotFound, errorMiddleware } from './error-middleware.ts';
import { AppError } from './errors.ts';
import { parseInput } from './validate.ts';

const queryEmail = 'person@example.com';
const queryPasswordHash = '$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNo';

// A tiny app with the same wiring server.ts will use: routes, apiNotFound, errorMiddleware.
function createTestApp() {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.get('/api/ok', (_request, response) => {
    response.json({ ok: true });
  });
  app.post('/api/echo', (request, response) => {
    const body = parseInput(z.object({ email: z.email(), password: z.string().min(8) }), request.body);
    response.json(body);
  });
  app.get('/api/app-error', () => {
    throw new AppError('email_not_verified', 'Email is not verified');
  });
  app.get('/api/zod-error', () => {
    z.object({ name: z.string() }).parse({});
  });
  app.get('/api/async-error', async () => {
    await Promise.resolve();
    throw new AppError('email_daily_limit_reached', 'Daily limit reached');
  });
  app.get('/api/crash', () => {
    throw new Error('secret database detail: password=hunter2');
  });
  app.get('/api/query-crash', async () => {
    await Promise.resolve();
    const pgError = Object.assign(new Error('duplicate key value violates unique constraint "users_email_unique"'), {
      code: '23505',
      detail: `Key (email)=(${queryEmail}) already exists.`,
    });
    throw new DrizzleQueryError(
      'insert into "users" ("email", "password_hash") values ($1, $2)',
      [queryEmail, queryPasswordHash],
      pgError,
    );
  });
  app.get('/api/late-error', (_request, response) => {
    response.write('partial');
    throw new AppError('not_found', 'late');
  });
  app.use('/api', apiNotFound);
  app.use(errorMiddleware);
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorMiddleware', () => {
  it('does not touch successful responses', async () => {
    const response = await request(createTestApp()).get('/api/ok');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('turns an AppError into { error: { code, message } } with its status', async () => {
    const response = await request(createTestApp()).get('/api/app-error');
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: { code: 'email_not_verified', message: 'Email is not verified' } });
  });

  it('handles an AppError thrown in an async handler (Express 5)', async () => {
    const response = await request(createTestApp()).get('/api/async-error');
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('email_daily_limit_reached');
  });

  it('turns invalid input into 400 validation_error with fields', async () => {
    const response = await request(createTestApp()).post('/api/echo').send({ email: 'nope', password: 'short' });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'validation_error',
        message: 'Invalid request',
        fields: { email: 'invalid_email', password: 'too_short' },
      },
    });
  });

  it('accepts valid input', async () => {
    const response = await request(createTestApp())
      .post('/api/echo')
      .send({ email: 'user@example.com', password: '12345678' });
    expect(response.status).toBe(200);
  });

  it('turns a ZodError that was not converted into 400 validation_error', async () => {
    const response = await request(createTestApp()).get('/api/zod-error');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toEqual({ name: 'invalid_type' });
  });

  it('answers a malformed JSON body with 400 validation_error', async () => {
    const response = await request(createTestApp())
      .post('/api/echo')
      .set('content-type', 'application/json')
      .send('{"email": ');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(JSON.stringify(response.body)).not.toContain('Unexpected');
  });

  it('answers a too large JSON body with 413 payload_too_large', async () => {
    const response = await request(createTestApp())
      .post('/api/echo')
      .send({ email: 'a'.repeat(2000) });
    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: { code: 'payload_too_large', message: 'Request body is too large' } });
  });

  it('writes a failed query to the log without its parameters, hashes or emails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(createTestApp()).get('/api/query-crash');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: { code: 'internal_error', message: 'Internal server error' } });
    expect(log).toHaveBeenCalledOnce();
    const logged = log.mock.calls.flat().join(' ');
    expect(logged).toContain('insert into "users"');
    expect(logged).toContain('code: 23505');
    for (const secret of [queryPasswordHash, queryEmail, 'params']) expect(logged).not.toContain(secret);
    expect(response.text).not.toContain(queryPasswordHash);
    expect(response.text).not.toContain(queryEmail);
  });

  it('hides the details of an unexpected error: 500 internal_error, no stack trace', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(createTestApp()).get('/api/crash');
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: { code: 'internal_error', message: 'Internal server error' } });
    expect(response.text).not.toContain('hunter2');
    expect(response.text).not.toContain('at ');
    expect(log).toHaveBeenCalledOnce();
  });

  it('does not log expected errors', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await request(createTestApp()).get('/api/app-error');
    await request(createTestApp()).post('/api/echo').send({});
    expect(log).not.toHaveBeenCalled();
  });

  it('hands the error to Express when the response has already started', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Express closes the connection; Supertest reports it as a failed request, not as a JSON error body.
    await expect(request(createTestApp()).get('/api/late-error')).rejects.toThrow();
  });
});

describe('apiNotFound', () => {
  it('answers an unknown /api route with JSON 404 not_found', async () => {
    const response = await request(createTestApp()).get('/api/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({ error: { code: 'not_found', message: 'Not found' } });
  });

  it('also covers other methods', async () => {
    const response = await request(createTestApp()).delete('/api/ok');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});
