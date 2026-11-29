import { z } from 'zod';

// Empty strings count as "not set" (an empty line in .env or on the hosting dashboard).
const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const optionalText = z.preprocess(emptyToUndefined, z.string().optional());

// One schema for both TTLs; only the default differs.
const ttlDays = (defaultDays: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(defaultDays));

const nodeEnvironments = ['development', 'test', 'production'] as const;

const port = z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).optional());

const optionalEmailAddress = z.preprocess(emptyToUndefined, z.email().optional());

// Used for the Verification link: http(s) address without a trailing slash (https is checked for production below).
const developmentAppBaseUrl = 'http://localhost:5173';

function appBaseUrlProblem(value: string, requireHttps: boolean): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'APP_BASE_URL must be a valid URL';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'APP_BASE_URL must start with http:// or https://';
  if (requireHttps && url.protocol !== 'https:') return 'APP_BASE_URL must start with https:// when NODE_ENV=production';
  if (value.endsWith('/')) return 'APP_BASE_URL must not end with a slash';
  return undefined;
}

const envSchema = z
  .object({
    // Strict: a typo such as "prod" or "Production" must not silently switch off the production rules.
    NODE_ENV: z.preprocess(emptyToUndefined, z.enum(nodeEnvironments).default('development')),
    PORT: port,
    API_PORT: port,
    DATABASE_URL: optionalText,
    KNOWLEDGE_TTL_DAYS: ttlDays(14),
    REVIEW_TTL_DAYS: ttlDays(30),
    SEED_USER_EMAIL: optionalText,
    SEED_USER_PASSWORD: optionalText,
    SEED_ADMIN_EMAIL: optionalText,
    SEED_ADMIN_PASSWORD: optionalText,
    BREVO_API_KEY: optionalText,
    EMAIL_FROM: optionalEmailAddress,
    EMAIL_FROM_NAME: z.preprocess(emptyToUndefined, z.string().default('TechRemind')),
    APP_BASE_URL: optionalText,
    EMAIL_DAILY_LIMIT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(250)),
  })
  .superRefine((env, context) => {
    const production = env.NODE_ENV === 'production';
    const required = (name: 'BREVO_API_KEY' | 'EMAIL_FROM' | 'APP_BASE_URL') => {
      if (production && !env[name]) {
        context.addIssue({ code: 'custom', path: [name], message: `${name} is required when NODE_ENV=production` });
      }
    };
    required('BREVO_API_KEY');
    required('EMAIL_FROM');
    required('APP_BASE_URL');
    // The Brevo sender needs a sender address; without a key the log-only sender is used and EMAIL_FROM is ignored.
    if (env.BREVO_API_KEY && !env.EMAIL_FROM && !production) {
      context.addIssue({ code: 'custom', path: ['EMAIL_FROM'], message: 'EMAIL_FROM is required when BREVO_API_KEY is set' });
    }
    if (env.APP_BASE_URL) {
      const problem = appBaseUrlProblem(env.APP_BASE_URL, production);
      if (problem) context.addIssue({ code: 'custom', path: ['APP_BASE_URL'], message: problem });
    }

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
  nodeEnv: (typeof nodeEnvironments)[number];
  isProduction: boolean;
  port: number;
  databaseUrl: string | undefined;
  knowledgeTtlDays: number;
  reviewTtlDays: number;
  seedUser: { email: string | undefined; password: string | undefined };
  seedAdmin: { email: string | undefined; password: string | undefined };
  // Email verification. Without brevoApiKey (development only) the log-only sender is used.
  brevoApiKey: string | undefined;
  emailFrom: string | undefined;
  emailFromName: string;
  appBaseUrl: string;
  emailDailyLimit: number;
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
    brevoApiKey: env.BREVO_API_KEY,
    emailFrom: env.EMAIL_FROM,
    emailFromName: env.EMAIL_FROM_NAME,
    appBaseUrl: env.APP_BASE_URL ?? developmentAppBaseUrl,
    emailDailyLimit: env.EMAIL_DAILY_LIMIT,
  };
}
