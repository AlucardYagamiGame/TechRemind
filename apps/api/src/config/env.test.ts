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
  it('uses the default TTLs and leaves optional values empty', () => {
    const config = loadConfig({});
    expect(config.knowledgeTtlDays).toBe(14);
    expect(config.reviewTtlDays).toBe(30);
    expect(config.databaseUrl).toBeUndefined();
    expect(config.seedUser.email).toBeUndefined();
  });

  it('reads values and treats empty strings as not set', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgresql://x',
      KNOWLEDGE_TTL_DAYS: '7',
      REVIEW_TTL_DAYS: '',
      SEED_ADMIN_EMAIL: '',
    });
    expect(config.databaseUrl).toBe('postgresql://x');
    expect(config.knowledgeTtlDays).toBe(7);
    expect(config.reviewTtlDays).toBe(30);
    expect(config.seedAdmin.email).toBeUndefined();
  });

  it('rejects an invalid TTL', () => {
    expect(() => loadConfig({ KNOWLEDGE_TTL_DAYS: 'abc' })).toThrow();
    expect(() => loadConfig({ REVIEW_TTL_DAYS: '0' })).toThrow();
  });

  it('requires REVIEW_TTL_DAYS to be greater than KNOWLEDGE_TTL_DAYS', () => {
    expect(() =>
      loadConfig({ KNOWLEDGE_TTL_DAYS: '30', REVIEW_TTL_DAYS: '30' }),
    ).toThrow(/greater than/);
    expect(() => loadConfig({ KNOWLEDGE_TTL_DAYS: '40' })).toThrow(
      /greater than/,
    );
    expect(loadConfig({ KNOWLEDGE_TTL_DAYS: '29' }).knowledgeTtlDays).toBe(29);
  });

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

  it('accepts only development, test and production as NODE_ENV (default development)', () => {
    expect(loadConfig({}).nodeEnv).toBe('development');
    expect(loadConfig({ NODE_ENV: '' }).nodeEnv).toBe('development');
    expect(loadConfig({ NODE_ENV: 'development' }).nodeEnv).toBe('development');
    expect(loadConfig({ NODE_ENV: 'test' }).nodeEnv).toBe('test');
    expect(loadConfig({ NODE_ENV: 'test' }).isProduction).toBe(false);
    expect(
      loadConfig({
        ...productionEmailEnv,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://x',
      }).nodeEnv,
    ).toBe('production');
    for (const value of [
      'prod',
      'Production',
      'PRODUCTION',
      'staging',
      ' production',
      'production ',
    ]) {
      expect(() => loadConfig({ NODE_ENV: value }), value).toThrow(/NODE_ENV/);
    }
  });

  it('reads the port: PORT, then API_PORT, then 3001', () => {
    expect(loadConfig({}).port).toBe(3001);
    expect(loadConfig({ API_PORT: '4000' }).port).toBe(4000);
    expect(loadConfig({ PORT: '10000', API_PORT: '4000' }).port).toBe(10000);
    expect(loadConfig({ PORT: '' }).port).toBe(3001);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow();
    expect(() => loadConfig({ PORT: '70000' })).toThrow();
  });

  describe('email settings', () => {
    const production = {
      ...productionEmailEnv,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
    };

    it('uses the development defaults', () => {
      const config = loadConfig({});
      expect(config.brevoApiKey).toBeUndefined();
      expect(config.emailFrom).toBeUndefined();
      expect(config.emailFromName).toBe('TechRemind');
      expect(config.appBaseUrl).toBe('http://localhost:5173');
      expect(config.emailDailyLimit).toBe(250);
    });

    it('reads the values and treats empty strings as not set', () => {
      const config = loadConfig({
        BREVO_API_KEY: 'xkeysib-fake',
        EMAIL_FROM: 'sender@example.com',
        EMAIL_FROM_NAME: 'Custom Name',
        APP_BASE_URL: 'http://localhost:4173',
        EMAIL_DAILY_LIMIT: '10',
      });
      expect(config.brevoApiKey).toBe('xkeysib-fake');
      expect(config.emailFrom).toBe('sender@example.com');
      expect(config.emailFromName).toBe('Custom Name');
      expect(config.appBaseUrl).toBe('http://localhost:4173');
      expect(config.emailDailyLimit).toBe(10);

      const empty = loadConfig({
        EMAIL_FROM_NAME: '',
        APP_BASE_URL: '',
        EMAIL_DAILY_LIMIT: '',
        BREVO_API_KEY: '',
      });
      expect(empty.emailFromName).toBe('TechRemind');
      expect(empty.appBaseUrl).toBe('http://localhost:5173');
      expect(empty.emailDailyLimit).toBe(250);
      expect(empty.brevoApiKey).toBeUndefined();
    });

    it('requires a positive integer EMAIL_DAILY_LIMIT', () => {
      expect(() => loadConfig({ EMAIL_DAILY_LIMIT: '0' })).toThrow();
      expect(() => loadConfig({ EMAIL_DAILY_LIMIT: '-5' })).toThrow();
      expect(() => loadConfig({ EMAIL_DAILY_LIMIT: '2.5' })).toThrow();
      expect(() => loadConfig({ EMAIL_DAILY_LIMIT: 'many' })).toThrow();
    });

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

    it('uses the public Cloudflare test secret outside production when none is set', () => {
      expect(loadConfig({}).turnstileSecretKey).toBe(
        '1x0000000000000000000000000000000AA',
      );
      expect(loadConfig({ TURNSTILE_SECRET_KEY: '' }).turnstileSecretKey).toBe(
        '1x0000000000000000000000000000000AA',
      );
      expect(
        loadConfig({ TURNSTILE_SECRET_KEY: 'my-own-secret' })
          .turnstileSecretKey,
      ).toBe('my-own-secret');
    });

    it('makes a random secret in development when none is set', () => {
      const first = loadConfig({}).authSecret;
      expect(first.length).toBeGreaterThanOrEqual(32);
      expect(loadConfig({}).authSecret).not.toBe(first);
    });

    it('does not require them outside production', () => {
      expect(() => loadConfig({ NODE_ENV: 'development' })).not.toThrow();
    });

    it('requires a sender address when the Brevo key is set in development', () => {
      expect(() => loadConfig({ BREVO_API_KEY: 'xkeysib-fake' })).toThrow(
        /EMAIL_FROM/,
      );
      expect(() => loadConfig({ EMAIL_FROM: 'not-an-email' })).toThrow();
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

  describe('Cloudinary', () => {
    const all = {
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: '123456',
      CLOUDINARY_API_SECRET: 'fake-secret',
      CLOUDINARY_UPLOAD_PRESET: 'avatars',
    };

    it('is off when no variable is set, also in production', () => {
      expect(loadConfig({}).cloudinary).toBeUndefined();
      expect(
        loadConfig({
          ...productionEmailEnv,
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://x',
        }).cloudinary,
      ).toBeUndefined();
    });

    it('reads all four variables', () => {
      expect(loadConfig(all).cloudinary).toEqual({
        cloudName: 'demo-cloud',
        apiKey: '123456',
        apiSecret: 'fake-secret',
        uploadPreset: 'avatars',
      });
    });

    it.each(Object.keys(all))('requires %s when another one is set', (name) => {
      expect(() => loadConfig({ ...all, [name]: '' })).toThrow(
        new RegExp(name),
      );
    });

    it.each(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_UPLOAD_PRESET'])(
      'rejects characters that could change the URL in %s',
      (name) => {
        expect(() => loadConfig({ ...all, [name]: 'a/b?c' })).toThrow();
      },
    );
  });

  describe('Gemini', () => {
    it('is off without a key, also in production', () => {
      expect(loadConfig({}).gemini).toBeUndefined();
      expect(loadConfig({ GEMINI_API_KEY: '' }).gemini).toBeUndefined();
      expect(
        loadConfig({
          ...productionEmailEnv,
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://x',
        }).gemini,
      ).toBeUndefined();
    });

    it('reads the key and uses the default model', () => {
      expect(loadConfig({ GEMINI_API_KEY: 'fake-key' }).gemini).toEqual({
        apiKey: 'fake-key',
        model: 'gemini-3.8-flash',
      });
      expect(
        loadConfig({ GEMINI_API_KEY: 'fake-key', GEMINI_MODEL: '' }).gemini
          ?.model,
      ).toBe('gemini-3.8-flash');
    });

    it('reads another model', () => {
      expect(
        loadConfig({
          GEMINI_API_KEY: 'fake-key',
          GEMINI_MODEL: 'gemini-3-flash-preview',
        }).gemini?.model,
      ).toBe('gemini-3-flash-preview');
    });

    it('reads the daily AI limit and uses 100 by default', () => {
      expect(loadConfig({}).aiDailyLimit).toBe(100);
      expect(loadConfig({ AI_DAILY_LIMIT: '' }).aiDailyLimit).toBe(100);
      expect(loadConfig({ AI_DAILY_LIMIT: '40' }).aiDailyLimit).toBe(40);
      expect(() => loadConfig({ AI_DAILY_LIMIT: '0' })).toThrow(
        /AI_DAILY_LIMIT/,
      );
    });

    it.each(['a/b', 'model?key=x', 'Gemini Flash'])(
      'rejects a model name that could change the URL: %s',
      (model) => {
        expect(() =>
          loadConfig({ GEMINI_API_KEY: 'fake-key', GEMINI_MODEL: model }),
        ).toThrow(/GEMINI_MODEL/);
      },
    );
  });
});
