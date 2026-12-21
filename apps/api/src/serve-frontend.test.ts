import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { serveFrontend } from './server.ts';

const distDir = mkdtempSync(path.join(tmpdir(), 'web-dist-'));
writeFileSync(
  path.join(distDir, 'index.html'),
  '<!doctype html><title>App</title>',
);
writeFileSync(path.join(distDir, 'robots.txt'), 'User-agent: *');
mkdirSync(path.join(distDir, 'assets'));
writeFileSync(path.join(distDir, 'assets', 'index-abc123.js'), 'export {};');

afterAll(() => rmSync(distDir, { recursive: true, force: true }));

function createApp() {
  const testApp = express();
  testApp.get('/api/ping', (_request, response) => {
    response.json({ ok: true });
  });
  serveFrontend(testApp, distDir);
  return testApp;
}

describe('serveFrontend', () => {
  it('serves index.html at the root', async () => {
    const response = await request(createApp()).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>App</title>');
  });

  it('returns index.html for client-side routes', async () => {
    const response = await request(createApp()).get('/some/page');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>App</title>');
  });

  it.each(['/llms.txt', '/assets/missing.js', '/.well-known/ard.json'])(
    'returns 404 for the missing file %s',
    async (url) => {
      const response = await request(createApp()).get(url);

      expect(response.status).toBe(404);
      expect(response.text).not.toContain('<title>App</title>');
    },
  );

  it('keeps API routes working and unknown API routes as 404', async () => {
    const app = createApp();

    expect((await request(app).get('/api/ping')).body).toEqual({ ok: true });
    expect((await request(app).get('/api/does-not-exist')).status).toBe(404);
  });
});
