import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.ts';

const productionEmailEnv = {
  BREVO_API_KEY: 'xkeysib-fake-key-for-tests',
  EMAIL_FROM: 'sender@example.com',
  APP_BASE_URL: 'https://techremind.example.com',
  AUTH_SECRET: 'fake-auth-secret-for-tests-32-chars',
  TURNSTILE_SECRET_KEY: 'fake-turnstile-secret-for-tests',
};

describe('loadConfig', () => {
  it('requires DATABASE_URL only in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() =>
      loadConfig({ NODE_ENV: 'production', DATABASE_URL: '' }),
    ).toThrow(/DATABASE_URL/);
    const production = loadConfig({
      ...productionEmailEnv,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
    });
    expect(production.isProduction).toBe(true);
    expect(loadConfig({ NODE_ENV: 'development' }).isProduction).toBe(false);
    expect(loadConfig({}).databaseUrl).toBeUndefined();
  });

  describe('email settings', () => {
    const production = {
      ...productionEmailEnv,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
    };

    it('requires the Brevo variables and APP_BASE_URL in production', () => {
      expect(loadConfig(production).isProduction).toBe(true);
      expect(() => loadConfig({ ...production, BREVO_API_KEY: '' })).toThrow(
        /BREVO_API_KEY/,
      );
      expect(() =>
        loadConfig({ ...production, EMAIL_FROM: undefined }),
      ).toThrow(/EMAIL_FROM/);
      expect(() =>
        loadConfig({ ...production, APP_BASE_URL: undefined }),
      ).toThrow(/APP_BASE_URL/);
    });

    it('requires an AUTH_SECRET of at least 32 characters in production', () => {
      expect(() =>
        loadConfig({ ...production, AUTH_SECRET: undefined }),
      ).toThrow(/AUTH_SECRET/);
      expect(() =>
        loadConfig({ ...production, AUTH_SECRET: 'too-short' }),
      ).toThrow(/AUTH_SECRET/);
    });

    it('requires TURNSTILE_SECRET_KEY in production and reads it', () => {
      expect(() =>
        loadConfig({ ...production, TURNSTILE_SECRET_KEY: undefined }),
      ).toThrow(/TURNSTILE_SECRET_KEY/);
      expect(() =>
        loadConfig({ ...production, TURNSTILE_SECRET_KEY: '' }),
      ).toThrow(/TURNSTILE_SECRET_KEY/);
      expect(loadConfig(production).turnstileSecretKey).toBe(
        'fake-turnstile-secret-for-tests',
      );
    });

    it('requires APP_BASE_URL to be https in production and to have no trailing slash', () => {
      expect(() =>
        loadConfig({
          ...production,
          APP_BASE_URL: 'http://techremind.example.com',
        }),
      ).toThrow(/https/);
      expect(() =>
        loadConfig({
          ...production,
          APP_BASE_URL: 'https://techremind.example.com/',
        }),
      ).toThrow(/slash/);
      expect(() =>
        loadConfig({ ...production, APP_BASE_URL: 'techremind.example.com' }),
      ).toThrow(/APP_BASE_URL/);
      expect(() =>
        loadConfig({ APP_BASE_URL: 'http://localhost:5173/' }),
      ).toThrow(/slash/);
      expect(() => loadConfig({ APP_BASE_URL: 'ftp://localhost' })).toThrow(
        /http/,
      );
      expect(
        loadConfig({ APP_BASE_URL: 'http://localhost:5173' }).appBaseUrl,
      ).toBe('http://localhost:5173');
    });
  });
});
