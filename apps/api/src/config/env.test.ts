import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.ts';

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
    expect(() => loadConfig({ KNOWLEDGE_TTL_DAYS: '30', REVIEW_TTL_DAYS: '30' })).toThrow(/greater than/);
    expect(() => loadConfig({ KNOWLEDGE_TTL_DAYS: '40' })).toThrow(/greater than/);
    expect(loadConfig({ KNOWLEDGE_TTL_DAYS: '29' }).knowledgeTtlDays).toBe(29);
  });

  it('requires DATABASE_URL only in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
    const production = loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://x' });
    expect(production.isProduction).toBe(true);
    expect(loadConfig({ NODE_ENV: 'development' }).isProduction).toBe(false);
    expect(loadConfig({}).databaseUrl).toBeUndefined();
  });

  it('reads the port: PORT, then API_PORT, then 3001', () => {
    expect(loadConfig({}).port).toBe(3001);
    expect(loadConfig({ API_PORT: '4000' }).port).toBe(4000);
    expect(loadConfig({ PORT: '10000', API_PORT: '4000' }).port).toBe(10000);
    expect(loadConfig({ PORT: '' }).port).toBe(3001);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow();
    expect(() => loadConfig({ PORT: '70000' })).toThrow();
  });
});
