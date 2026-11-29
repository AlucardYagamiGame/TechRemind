import { z } from 'zod';

// Empty strings count as "not set" (an empty line in .env or on the hosting dashboard).
const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const optionalText = z.preprocess(emptyToUndefined, z.string().optional());

// One schema for both TTLs; only the default differs.
const ttlDays = (defaultDays: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(defaultDays));

const port = z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).optional());

const envSchema = z
  .object({
    NODE_ENV: optionalText,
    PORT: port,
    API_PORT: port,
    DATABASE_URL: optionalText,
    KNOWLEDGE_TTL_DAYS: ttlDays(14),
    REVIEW_TTL_DAYS: ttlDays(30),
    SEED_USER_EMAIL: optionalText,
    SEED_USER_PASSWORD: optionalText,
    SEED_ADMIN_EMAIL: optionalText,
    SEED_ADMIN_PASSWORD: optionalText,
  })
  .superRefine((env, context) => {
    if (env.REVIEW_TTL_DAYS <= env.KNOWLEDGE_TTL_DAYS) {
      context.addIssue({
        code: 'custom',
        path: ['REVIEW_TTL_DAYS'],
        message: 'REVIEW_TTL_DAYS must be greater than KNOWLEDGE_TTL_DAYS',
      });
    }
    if (env.NODE_ENV === 'production' && !env.DATABASE_URL) {
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required when NODE_ENV=production',
      });
    }
  });

export interface AppConfig {
  nodeEnv: string | undefined;
  isProduction: boolean;
  port: number;
  databaseUrl: string | undefined;
  knowledgeTtlDays: number;
  reviewTtlDays: number;
  seedUser: { email: string | undefined; password: string | undefined };
  seedAdmin: { email: string | undefined; password: string | undefined };
}

// Reads and validates the environment variables. `source` is a parameter so tests can pass a plain object.
// Throws a ZodError when something is invalid; the caller (server start) logs it and exits with code 1.
export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const env = envSchema.parse(source);
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    // Hosting platforms pass PORT; locally API_PORT or 3001 is used.
    port: env.PORT ?? env.API_PORT ?? 3001,
    databaseUrl: env.DATABASE_URL,
    knowledgeTtlDays: env.KNOWLEDGE_TTL_DAYS,
    reviewTtlDays: env.REVIEW_TTL_DAYS,
    seedUser: { email: env.SEED_USER_EMAIL, password: env.SEED_USER_PASSWORD },
    seedAdmin: { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD },
  };
}
