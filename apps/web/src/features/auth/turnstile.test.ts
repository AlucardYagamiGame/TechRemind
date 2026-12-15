import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TurnstileApi } from './turnstile.ts';

const turnstileScripts = () =>
  document.head.querySelectorAll<HTMLScriptElement>(
    'script[src*="challenges.cloudflare.com"]',
  );

const fakeApi = (): TurnstileApi => ({
  render: () => 'widget',
  remove: () => undefined,
});

async function freshModule() {
  vi.resetModules();
  return import('./turnstile.ts');
}

beforeEach(() => {
  delete window.turnstile;
});

afterEach(() => {
  turnstileScripts().forEach((script) => script.remove());
  vi.unstubAllEnvs();
});

describe('loadTurnstile', () => {
  it('adds the explicit-render script once and resolves when it has started', async () => {
    const { loadTurnstile } = await freshModule();
    const first = loadTurnstile();
    const second = loadTurnstile();

    expect(turnstileScripts()).toHaveLength(1);
    expect(turnstileScripts()[0]?.src).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    );

    const api = fakeApi();
    window.turnstile = api;
    turnstileScripts()[0]?.dispatchEvent(new Event('load'));

    expect(await first).toBe(api);
    expect(await second).toBe(api);
  });

  it('does not add a script when Turnstile is already there', async () => {
    const { loadTurnstile } = await freshModule();
    const api = fakeApi();
    window.turnstile = api;

    expect(await loadTurnstile()).toBe(api);
    expect(turnstileScripts()).toHaveLength(0);
  });

  it('rejects when the script fails to load, removes it and allows a new try', async () => {
    const { loadTurnstile } = await freshModule();
    const failed = loadTurnstile();
    turnstileScripts()[0]?.dispatchEvent(new Event('error'));

    await expect(failed).rejects.toThrow('failed to load');
    expect(turnstileScripts()).toHaveLength(0);

    const retry = loadTurnstile();
    expect(turnstileScripts()).toHaveLength(1);
    const api = fakeApi();
    window.turnstile = api;
    turnstileScripts()[0]?.dispatchEvent(new Event('load'));
    expect(await retry).toBe(api);
  });

  it('rejects when the script loaded but Turnstile did not start', async () => {
    const { loadTurnstile } = await freshModule();
    const promise = loadTurnstile();
    turnstileScripts()[0]?.dispatchEvent(new Event('load'));

    await expect(promise).rejects.toThrow('did not start');
    expect(turnstileScripts()).toHaveLength(0);
  });
});

describe('turnstileSiteKey', () => {
  it('uses the configured key', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'my-site-key');
    const { turnstileSiteKey } = await freshModule();
    expect(turnstileSiteKey()).toBe('my-site-key');
  });

  it('falls back to the public Cloudflare test key outside production', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const { turnstileSiteKey } = await freshModule();
    expect(turnstileSiteKey()).toBe('1x00000000000000000000AA');
  });

  it('has no key in production when none is configured', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    vi.stubEnv('PROD', true);
    const { turnstileSiteKey } = await freshModule();
    expect(turnstileSiteKey()).toBeUndefined();
  });
});
