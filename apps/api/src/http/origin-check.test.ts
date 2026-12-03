import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createOriginCheck } from './origin-check.ts';
import { errorMiddleware } from './error-middleware.ts';

function createApp(isProduction: boolean) {
  const app = express();
  app.use(createOriginCheck({ isProduction }));
  app.all('/thing', (_request, response) => {
    response.json({ ok: true });
  });
  app.use(errorMiddleware);
  return app;
}

const host = 'app.test:3001';

async function send(
  app: express.Express,
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  origin?: string,
) {
  let call = request(app)[method]('/thing').set('Host', host);
  if (origin !== undefined) call = call.set('Origin', origin);
  return call;
}

describe('Origin check', () => {
  it.each(['post', 'put', 'delete'] as const)(
    'lets %s through when Origin has the same host and port as Host',
    async (method) => {
      const response = await send(
        createApp(false),
        method,
        'http://app.test:3001',
      );
      expect(response.status).toBe(200);
    },
  );

  it.each(['post', 'put', 'delete'] as const)(
    'refuses %s from another site with 403 forbidden_origin',
    async (method) => {
      const response = await send(
        createApp(false),
        method,
        'https://evil.example',
      );
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: { code: 'forbidden_origin', message: expect.any(String) },
      });
    },
  );

  it('refuses the same host with another port, and the same name with a subdomain', async () => {
    expect(
      (await send(createApp(false), 'post', 'http://app.test:5173')).status,
    ).toBe(403);
    expect(
      (await send(createApp(false), 'post', 'http://app.test')).status,
    ).toBe(403);
    expect(
      (await send(createApp(false), 'post', 'http://evil.app.test:3001'))
        .status,
    ).toBe(403);
  });

  it('compares the host case-insensitively and ignores the scheme', async () => {
    expect(
      (await send(createApp(false), 'post', 'HTTPS://APP.test:3001')).status,
    ).toBe(200);
  });

  it('refuses Origin: null and an Origin that is not a URL', async () => {
    expect((await send(createApp(false), 'post', 'null')).status).toBe(403);
    expect((await send(createApp(false), 'post', 'not a url')).status).toBe(
      403,
    );
  });

  it('does not check GET (and other methods that do not change data here)', async () => {
    expect(
      (await send(createApp(false), 'get', 'https://evil.example')).status,
    ).toBe(200);
    expect(
      (await send(createApp(false), 'patch', 'https://evil.example')).status,
    ).toBe(200);
  });

  it('a missing Origin is allowed in development and tests', async () => {
    expect((await send(createApp(false), 'post')).status).toBe(200);
  });

  it('a missing Origin is refused in production, a matching one is allowed', async () => {
    const refused = await send(createApp(true), 'post');
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('forbidden_origin');

    expect(
      (await send(createApp(true), 'post', 'http://app.test:3001')).status,
    ).toBe(200);
    expect(
      (await send(createApp(true), 'post', 'https://evil.example')).status,
    ).toBe(403);
  });

  it('GET without Origin works in production', async () => {
    expect((await send(createApp(true), 'get')).status).toBe(200);
  });
});
