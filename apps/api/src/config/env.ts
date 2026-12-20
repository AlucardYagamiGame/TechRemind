import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { CloudinaryConfig } from '../auth/cloudinary.ts';
import type { DeeplConfig } from '../collections/deepl.ts';
import type { GeminiConfig } from '../collections/gemini.ts';
import { aiCleanDefaultDailyLimit } from './rate-limits.ts';

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const optionalText = z.preprocess(emptyToUndefined, z.string().optional());

const ttlDays = (defaultDays: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(defaultDays),
  );

const nodeEnvironments = ['development', 'test', 'production'] as const;

const port = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(65535).optional(),
);

const optionalEmailAddress = z.preprocess(
  emptyToUndefined,
  z.email().optional(),
);

const cloudinaryName = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must contain only letters, digits, - and _')
    .optional(),
);

const geminiModel = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(
      /^[a-z0-9.-]+$/,
      'must contain only lowercase letters, digits, . and -',
    )
    .default('gemini-3.8-flash'),
);

const cloudinaryVariables = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'CLOUDINARY_UPLOAD_PRESET',
] as const;

const minAuthSecretLength = 32;

const developmentAppBaseUrl = 'http://localhost:5173';

const turnstileTestSecretKey = '1x0000000000000000000000000000000AA';

function appBaseUrlProblem(
  value: string,
  requireHttps: boolean,
): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'APP_BASE_URL must be a valid URL';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    return 'APP_BASE_URL must start with http:// or https://';
  if (requireHttps && url.protocol !== 'https:')
    return 'APP_BASE_URL must start with https:// when NODE_ENV=production';
  if (value.endsWith('/')) return 'APP_BASE_URL must not end with a slash';
  return undefined;
}

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(nodeEnvironments).default('development'),
    ),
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
    EMAIL_FROM_NAME: z.preprocess(
      emptyToUndefined,
      z.string().default('TechRemind'),
    ),
    APP_BASE_URL: optionalText,
    AUTH_SECRET: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .min(
          minAuthSecretLength,
          `AUTH_SECRET must be at least ${minAuthSecretLength} characters`,
        )
        .optional(),
    ),
    TURNSTILE_SECRET_KEY: optionalText,
    CLOUDINARY_CLOUD_NAME: cloudinaryName,
    CLOUDINARY_API_KEY: optionalText,
    CLOUDINARY_API_SECRET: optionalText,
    CLOUDINARY_UPLOAD_PRESET: cloudinaryName,
    GEMINI_API_KEY: optionalText,
    GEMINI_MODEL: geminiModel,
    DEEPL_API_KEY: optionalText,
    AI_DAILY_LIMIT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().default(aiCleanDefaultDailyLimit),
    ),
    EMAIL_DAILY_LIMIT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().default(250),
    ),
  })
  .superRefine((env, context) => {
    const production = env.NODE_ENV === 'production';
    const required = (
      name:
        | 'BREVO_API_KEY'
        | 'EMAIL_FROM'
        | 'APP_BASE_URL'
        | 'AUTH_SECRET'
        | 'TURNSTILE_SECRET_KEY',
    ) => {
      if (production && !env[name]) {
        context.addIssue({
          code: 'custom',
          path: [name],
          message: `${name} is required when NODE_ENV=production`,
        });
      }
    };
    required('BREVO_API_KEY');
    required('EMAIL_FROM');
    required('APP_BASE_URL');
    required('AUTH_SECRET');
    required('TURNSTILE_SECRET_KEY');
    if (env.BREVO_API_KEY && !env.EMAIL_FROM && !production) {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_FROM'],
        message: 'EMAIL_FROM is required when BREVO_API_KEY is set',
      });
    }
    const setCloudinary = cloudinaryVariables.filter((name) => env[name]);
    if (setCloudinary.length > 0 && setCloudinary.length < 4) {
      for (const name of cloudinaryVariables) {
        if (!env[name])
          context.addIssue({
            code: 'custom',
            path: [name],
            message: `${name} is required when another CLOUDINARY_ variable is set`,
          });
      }
    }
    if (env.APP_BASE_URL) {
      const problem = appBaseUrlProblem(env.APP_BASE_URL, production);
      if (problem)
        context.addIssue({
          code: 'custom',
          path: ['APP_BASE_URL'],
          message: problem,
        });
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
  brevoApiKey: string | undefined;
  emailFrom: string | undefined;
  emailFromName: string;
  appBaseUrl: string;
  emailDailyLimit: number;
  authSecret: string;
  turnstileSecretKey: string;
  cloudinary: CloudinaryConfig | undefined;
  gemini: GeminiConfig | undefined;
  deepl: DeeplConfig | undefined;
  aiDailyLimit: number;
}

export function loadConfig(
  source: Record<string, string | undefined> = process.env,
): AppConfig {
  const env = envSchema.parse(source);
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT ?? env.API_PORT ?? 3001,
    databaseUrl: env.DATABASE_URL,
    knowledgeTtlDays: env.KNOWLEDGE_TTL_DAYS,
    reviewTtlDays: env.REVIEW_TTL_DAYS,
    seedUser: { email: env.SEED_USER_EMAIL, password: env.SEED_USER_PASSWORD },
    seedAdmin: {
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
    },
    brevoApiKey: env.BREVO_API_KEY,
    emailFrom: env.EMAIL_FROM,
    emailFromName: env.EMAIL_FROM_NAME,
    appBaseUrl: env.APP_BASE_URL ?? developmentAppBaseUrl,
    emailDailyLimit: env.EMAIL_DAILY_LIMIT,
    authSecret: env.AUTH_SECRET ?? randomBytes(32).toString('base64url'),
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY ?? turnstileTestSecretKey,
    cloudinary:
      env.CLOUDINARY_CLOUD_NAME &&
      env.CLOUDINARY_API_KEY &&
      env.CLOUDINARY_API_SECRET &&
      env.CLOUDINARY_UPLOAD_PRESET
        ? {
            cloudName: env.CLOUDINARY_CLOUD_NAME,
            apiKey: env.CLOUDINARY_API_KEY,
            apiSecret: env.CLOUDINARY_API_SECRET,
            uploadPreset: env.CLOUDINARY_UPLOAD_PRESET,
          }
        : undefined,
    gemini: env.GEMINI_API_KEY
      ? { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }
      : undefined,
    deepl: env.DEEPL_API_KEY ? { apiKey: env.DEEPL_API_KEY } : undefined,
    aiDailyLimit: env.AI_DAILY_LIMIT,
  };
}
