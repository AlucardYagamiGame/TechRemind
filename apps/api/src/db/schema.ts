// Drizzle tables. This file imports nothing from the project, so drizzle-kit can load it.
// Table names are plural snake_case; the column keys are camelCase (see docs/architecture/data-model.md).
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('user'),
    // Empty = Unverified account. Set once, when a Verification link is used (or by the seed); never cleared.
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    check('users_role_check', sql`${table.role} in ('user', 'admin')`),
    check('users_email_lowercase_check', sql`${table.email} = lower(${table.email})`),
  ],
);

// Login sessions (not training Sessions). `id` is the SHA-256 hex hash of the session token.
export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('auth_sessions_user_id_idx').on(table.userId),
    index('auth_sessions_expires_at_idx').on(table.expiresAt),
  ],
);

// One row per email that contains a Verification link. `id` is the SHA-256 hex hash of the token (the token is only in the email).
export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (table) => [
    index('email_verification_tokens_user_id_created_at_idx').on(table.userId, table.createdAt),
    index('email_verification_tokens_created_at_idx').on(table.createdAt),
  ],
);

export const topics = pgTable(
  'topics',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    nameUk: text('name_uk').notNull(),
    nameEn: text('name_en').notNull(),
    descriptionUk: text('description_uk').notNull().default(''),
    descriptionEn: text('description_en').notNull().default(''),
    quizEnabled: boolean('quiz_enabled').notNull().default(false),
    sortOrder: integer('sort_order').notNull(),
    // Set by the seed when the Topic is missing from seed.json; public queries filter `retiredAt is null`.
    retiredAt: timestamp('retired_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('topics_slug_unique').on(table.slug)],
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug'),
    visibility: text('visibility').notNull().default('public'),
    ownerId: uuid('owner_id').references(() => users.id),
    topicId: uuid('topic_id').references(() => topics.id),
    promptUk: text('prompt_uk').notNull(),
    promptEn: text('prompt_en').notNull(),
    answerUk: text('answer_uk').notNull(),
    answerEn: text('answer_en').notNull(),
    explanationUk: text('explanation_uk'),
    explanationEn: text('explanation_en'),
    sortOrder: integer('sort_order').notNull(),
    // Set by the seed when the Question is missing from seed.json; progress rows are kept.
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('questions_slug_unique').on(table.slug),
    index('questions_topic_id_idx').on(table.topicId),
    index('questions_visibility_topic_id_idx').on(table.visibility, table.topicId),
    check('questions_visibility_check', sql`${table.visibility} in ('public', 'private')`),
    check(
      'questions_public_has_slug_and_topic_check',
      sql`${table.visibility} <> 'public' or (${table.slug} is not null and ${table.topicId} is not null)`,
    ),
  ],
);

export const quizOptions = pgTable(
  'quiz_options',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    textUk: text('text_uk').notNull(),
    textEn: text('text_en').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    index('quiz_options_question_id_idx').on(table.questionId),
    // At most one correct option per Question.
    uniqueIndex('quiz_options_one_correct_per_question')
      .on(table.questionId)
      .where(sql`${table.isCorrect}`),
  ],
);

// `New` = no row, `Skipped` is never saved.
export const questionProgress = pgTable(
  'question_progress',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    statusUpdatedAt: timestamp('status_updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.questionId] }),
    index('question_progress_question_id_idx').on(table.questionId),
    check('question_progress_status_check', sql`${table.status} in ('known', 'unknown', 'for_review')`),
  ],
);
