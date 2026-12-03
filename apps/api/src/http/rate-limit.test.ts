import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generalRateLimit } from '../config/rate-limits.ts';
import { errorMiddleware } from './error-middleware.ts';
import { createGeneralLimiter } from './rate-limit.ts';

const MINUTE = 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2026-11-29T10:00:00.000Z'),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function createApp(limit = generalRateLimit) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(createGeneralLimiter(limit));
  app.get('/ping', (_request, response) => {
    response.json({ ok: true });
  });
  app.use(errorMiddleware);
  return app;
}

const ping = (app: express.Express, ip: string) =>
  request(app).get('/ping').set('X-Forwarded-For', ip);

describe('general limiter', () => {
  it('allows 120 requests per minute per IP and refuses the 121st with 429 too_many_requests', async () => {
    const app = createApp();
    for (let index = 0; index < 120; index += 1) {
      expect((await ping(app, '203.0.113.1')).status).toBe(200);
    }
    const refused = await ping(app, '203.0.113.1');
    expect(refused.status).toBe(429);
    expect(refused.body).toEqual({
      error: { code: 'too_many_requests', message: expect.any(String) },
    });
  });

  it('counts per IP address: another IP is not affected', async () => {
    const app = createApp({ limit: 2, windowMs: MINUTE });
    await ping(app, '203.0.113.1');
    await ping(app, '203.0.113.1');
    expect((await ping(app, '203.0.113.1')).status).toBe(429);
    expect((await ping(app, '203.0.113.2')).status).toBe(200);
  });

  it('allows requests again after the window', async () => {
    const app = createApp({ limit: 1, windowMs: MINUTE });
    expect((await ping(app, '203.0.113.1')).status).toBe(200);
    expect((await ping(app, '203.0.113.1')).status).toBe(429);
    vi.setSystemTime(new Date(Date.now() + MINUTE));
    expect((await ping(app, '203.0.113.1')).status).toBe(200);
  });
});
