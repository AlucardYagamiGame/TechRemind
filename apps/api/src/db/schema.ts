import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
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
    avatarUrl: text('avatar_url'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    check('users_role_check', sql`${table.role} in ('user', 'admin')`),
    check(
      'users_email_lowercase_check',
      sql`${table.email} = lower(${table.email})`,
    ),
  ],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('auth_sessions_user_id_idx').on(table.userId),
    index('auth_sessions_expires_at_idx').on(table.expiresAt),
  ],
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (table) => [
    index('email_verification_tokens_user_id_created_at_idx').on(
      table.userId,
      table.createdAt,
    ),
    index('email_verification_tokens_created_at_idx').on(table.createdAt),
  ],
);

export const registrationCodes = pgTable(
  'registration_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    attemptId: uuid('attempt_id').notNull(),
    email: text('email').notNull(),
    purpose: text('purpose')
      .$type<'registration' | 'reset'>()
      .notNull()
      .default('registration'),
    codeHash: text('code_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    failedAttempts: integer('failed_attempts').notNull().default(0),
  },
  (table) => [
    index('registration_codes_attempt_id_created_at_idx').on(
      table.attemptId,
      table.createdAt,
    ),
    index('registration_codes_created_at_idx').on(table.createdAt),
    check(
      'registration_codes_email_lowercase_check',
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      'registration_codes_purpose_check',
      sql`${table.purpose} in ('registration', 'reset')`,
    ),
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
    retiredAt: timestamp('retired_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('topics_slug_unique').on(table.slug)],
);

export const collections = pgTable(
  'collections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('collections_owner_id_lower_title_unique').on(
      table.ownerId,
      sql`lower(${table.title})`,
    ),
  ],
);

export const questions = pgTable(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug'),
    visibility: text('visibility').notNull().default('public'),
    ownerId: uuid('owner_id').references(() => users.id),
    topicId: uuid('topic_id').references(() => topics.id),
    collectionId: uuid('collection_id').references(() => collections.id, {
      onDelete: 'cascade',
    }),
    promptUk: text('prompt_uk').notNull(),
    promptEn: text('prompt_en').notNull(),
    answerUk: text('answer_uk').notNull(),
    answerEn: text('answer_en').notNull(),
    explanationUk: text('explanation_uk'),
    explanationEn: text('explanation_en'),
    sortOrder: integer('sort_order').notNull(),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('questions_slug_unique').on(table.slug),
    index('questions_topic_id_idx').on(table.topicId),
    index('questions_visibility_topic_id_idx').on(
      table.visibility,
      table.topicId,
    ),
    index('questions_collection_id_sort_order_idx').on(
      table.collectionId,
      table.sortOrder,
    ),
    index('questions_owner_id_idx').on(table.ownerId),
    check(
      'questions_visibility_check',
      sql`${table.visibility} in ('public', 'private')`,
    ),
    check(
      'questions_public_has_slug_and_topic_check',
      sql`${table.visibility} <> 'public' or (${table.slug} is not null and ${table.topicId} is not null)`,
    ),
    check(
      'questions_private_shape_check',
      sql`(${table.visibility} <> 'private' or (${table.ownerId} is not null and ${table.collectionId} is not null and ${table.topicId} is null)) and (${table.visibility} <> 'public' or ${table.collectionId} is null)`,
    ),
    check(
      'questions_private_has_language_check',
      sql`${table.visibility} <> 'private' or (${table.promptUk} <> '' and ${table.answerUk} <> '') or (${table.promptEn} <> '' and ${table.answerEn} <> '')`,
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
    uniqueIndex('quiz_options_one_correct_per_question')
      .on(table.questionId)
      .where(sql`${table.isCorrect}`),
  ],
);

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
    statusUpdatedAt: timestamp('status_updated_at', {
      withTimezone: true,
    }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.questionId] }),
    index('question_progress_question_id_idx').on(table.questionId),
    check(
      'question_progress_status_check',
      sql`${table.status} in ('known', 'unknown', 'for_review')`,
    ),
  ],
);

export const activityDays = pgTable(
  'activity_days',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    answerCount: integer('answer_count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

export const trainingSessions = pgTable(
  'training_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull(),
    topicIds: uuid('topic_ids').array().notNull(),
    collectionIds: uuid('collection_ids')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    knownCount: integer('known_count').notNull(),
    unknownCount: integer('unknown_count').notNull(),
    forReviewCount: integer('for_review_count').notNull(),
    skippedCount: integer('skipped_count').notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('training_sessions_user_id_finished_at_idx').on(
      table.userId,
      table.finishedAt,
    ),
    check(
      'training_sessions_mode_check',
      sql`${table.mode} in ('self_check', 'quiz')`,
    ),
  ],
);
