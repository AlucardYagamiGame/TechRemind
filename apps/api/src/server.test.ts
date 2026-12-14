import { Router } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, createApp } from './server.ts';

describe('GET /api/version', () => {
  it('responds with the API name and a semantic version', async () => {
    const response = await request(app).get('/api/version');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      name: 'api',
      version: expect.stringMatching(/^\d+\.\d+\.\d+/),
    });
  });

  it('returns a JSON 404 not_found for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toEqual({
      error: { code: 'not_found', message: expect.any(String) },
    });
  });
});

describe('the exported app (no database)', () => {
  it('has no auth routes: importing the app never touches the database', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});

describe('createApp wiring', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-11-29T10:00:00.000Z'),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function appWith(
    routes: (router: Router) => void,
    options: Parameters<typeof createApp>[0] = {},
  ) {
    const router = Router();
    routes(router);
    return createApp({ ...options, authRouter: router });
  }

  it('a malformed JSON body is 400 validation_error without details of the parser', async () => {
    const response = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"a": ');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(JSON.stringify(response.body)).not.toMatch(
      /SyntaxError|node_modules/,
    );
  });

  it('a too large JSON body is 413 payload_too_large', async () => {
    const response = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ text: 'a'.repeat(200 * 1024) }));

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: 'payload_too_large', message: expect.any(String) },
    });
  });

  it('an unexpected error is 500 internal_error without a stack trace, and it is logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const crashing = appWith((router) => {
      router.get('/boom', () => {
        throw new Error('database password is hunter2');
      });
      router.get('/boom-async', async () => {
        await Promise.resolve();
        throw new Error('secret detail');
      });
    });

    for (const path of ['/api/auth/boom', '/api/auth/boom-async']) {
      const response = await request(crashing).get(path);
      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: { code: 'internal_error', message: 'Internal server error' },
      });
      expect(JSON.stringify(response.body)).not.toMatch(
        /hunter2|secret|stack|at /,
      );
    }
    expect(log).toHaveBeenCalled();
  });

  it('unknown routes under a mounted router are 404 JSON too', async () => {
    const mounted = appWith(() => undefined);
    const response = await request(mounted).post('/api/auth/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('checks the Origin of POST requests: a foreign Origin is 403, no Origin is fine in development', async () => {
    const checked = appWith((router) => {
      router.post('/ping', (_request, response) => {
        response.json({ ok: true });
      });
    });

    const foreign = await request(checked)
      .post('/api/auth/ping')
      .set('Origin', 'https://evil.example');
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe('forbidden_origin');

    expect((await request(checked).post('/api/auth/ping')).status).toBe(200);
    expect(
      (
        await request(checked)
          .post('/api/auth/ping')
          .set('Host', 'app.test')
          .set('Origin', 'https://app.test')
      ).status,
    ).toBe(200);
  });

  it('in production a missing Origin is 403 and GET requests are not checked', async () => {
    const production = appWith(
      (router) => {
        router.post('/ping', (_request, response) => {
          response.json({ ok: true });
        });
      },
      { isProduction: true },
    );

    const refused = await request(production).post('/api/auth/ping');
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('forbidden_origin');
    expect((await request(production).get('/api/version')).status).toBe(200);
  });

  it('in production every response, refused ones too, carries Strict-Transport-Security', async () => {
    const production = createApp({
      isProduction: true,
      generalLimit: { limit: 2, windowMs: 60_000 },
    });

    const responses = [
      await request(production).get('/api/version'),
      await request(production).post('/api/anything'),
      await request(production).get('/api/version'),
      await request(production).get('/not-a-page'),
    ];

    expect(responses.map((response) => response.status)).toEqual([
      200, 403, 429, 404,
    ]);
    for (const response of responses) {
      expect(response.headers['strict-transport-security']).toBe(
        'max-age=31536000',
      );
    }
  });

  it('outside production there is no Strict-Transport-Security, so localhost stays on http', async () => {
    const response = await request(app).get('/api/version');

    expect(response.headers['strict-transport-security']).toBeUndefined();
  });

  it('the Origin check runs before the body is parsed: a foreign Origin with bad JSON is 403', async () => {
    const response = await request(app)
      .post('/api/anything')
      .set('Origin', 'https://evil.example')
      .set('Content-Type', 'application/json')
      .send('{"a": ');
    expect(response.status).toBe(403);
  });

  it('limits all of /api per IP: 429 too_many_requests (trust proxy 1: the client IP comes from X-Forwarded-For)', async () => {
    const limited = createApp({ generalLimit: { limit: 2, windowMs: 60_000 } });
    const get = (ip: string) =>
      request(limited).get('/api/version').set('X-Forwarded-For', ip);

    expect((await get('203.0.113.1')).status).toBe(200);
    expect((await get('203.0.113.1')).status).toBe(200);
    const refused = await get('203.0.113.1');
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_requests');
    expect((await get('203.0.113.2')).status).toBe(200);
  });

  it('refuses over the limit before anything else, also unknown routes', async () => {
    const limited = createApp({ generalLimit: { limit: 1, windowMs: 60_000 } });
    expect((await request(limited).get('/api/nope')).status).toBe(404);
    expect((await request(limited).get('/api/nope')).status).toBe(429);
  });
});
