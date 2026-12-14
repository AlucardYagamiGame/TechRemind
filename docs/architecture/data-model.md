# Data model

Decisions that affect the model are in [decisions.md](decisions.md) (storage, authentication, email verification, question ownership, decay on read, no stored Sessions, seeding, data model approval).

> **Status of the email verification changes (users.emailVerifiedAt, email_verification_tokens):** decided on 2026-11-29 and implemented in the backend: schema in `db/schema.ts`, migration `0002_married_shotgun` (not applied by the assistant; it runs on the next server start), seed rule in `db/seed.ts`. The frontend is not done.

PostgreSQL on Neon, accessed with Drizzle ORM. Table names are plural `snake_case`; in TypeScript the columns are `camelCase` (shown below as in code). Primary keys are `uuid` with `gen_random_uuid()`, except where noted. Timestamps are `timestamptz`.

## Entity-relationship diagram

Checked against `apps/api/src/db/schema.ts` and the migrations `0000`, `0001`, `0002` in `apps/api/drizzle/`. It shows keys, foreign keys and the key business columns, not every column or index (those are in "Tables" below). Mermaid has no marker for "nullable", so a nullable column has the comment `nullable`.

```mermaid
erDiagram
    users ||--o{ auth_sessions : "has login sessions"
    users ||--o{ email_verification_tokens : "has verification tokens"
    users ||--o{ question_progress : "has progress"
    questions ||--o{ question_progress : "is tracked by"
    topics |o--o{ questions : "topicId, optional"
    users |o--o{ questions : "ownerId, optional"
    questions ||--o{ quiz_options : "has options"

    users {
        uuid id PK
        text email UK "trimmed, lowercase"
        text passwordHash "Argon2id"
        text role "user or admin, default user"
        timestamptz emailVerifiedAt "nullable, empty = Unverified account"
        timestamptz createdAt
    }

    auth_sessions {
        text id PK "SHA-256 hash of the token"
        uuid userId FK
        timestamptz expiresAt
        timestamptz createdAt
    }

    email_verification_tokens {
        text id PK "SHA-256 hash of the token"
        uuid userId FK
        timestamptz createdAt
        timestamptz expiresAt
        timestamptz usedAt "nullable"
    }

    topics {
        uuid id PK
        text slug UK
        text nameUk
        text nameEn
        text descriptionUk "default empty"
        text descriptionEn "default empty"
        boolean quizEnabled "default false"
        integer sortOrder
        timestamptz retiredAt "nullable, set by the seed"
    }

    questions {
        uuid id PK
        text slug UK "nullable"
        text visibility "public or private, default public"
        uuid ownerId FK "nullable"
        uuid topicId FK "nullable"
        text promptUk
        text promptEn
        text answerUk
        text answerEn
        text explanationUk "nullable"
        text explanationEn "nullable"
        integer sortOrder
        timestamptz retiredAt "nullable, set by the seed"
        timestamptz createdAt
    }

    quiz_options {
        uuid id PK
        uuid questionId FK
        text textUk
        text textEn
        boolean isCorrect "one true per question"
        integer position
    }

    question_progress {
        uuid userId PK, FK
        uuid questionId PK, FK
        text status "known, unknown or for_review"
        timestamptz statusUpdatedAt "date the status was set"
    }
```

Cardinality and `ON DELETE` of each foreign key (from the migration SQL):

| Foreign key | Cardinality | On delete |
| --- | --- | --- |
| `auth_sessions.userId` -> `users.id` | one User, many `auth_sessions`; required | cascade (deleted with the User) |
| `email_verification_tokens.userId` -> `users.id` | one User, many tokens; required | cascade (deleted with the User) |
| `question_progress.userId` -> `users.id` | one User, many progress rows; required | cascade |
| `question_progress.questionId` -> `questions.id` | one Question, many progress rows; required | cascade |
| `quiz_options.questionId` -> `questions.id` | one Question, many options; required | cascade |
| `questions.topicId` -> `topics.id` | one Topic, many Questions; a Question has zero or one Topic | no action (a Topic or User row cannot be deleted while Questions refer to it) |
| `questions.ownerId` -> `users.id` | one User, many Questions; a Question has zero or one owner | no action |

`question_progress` is the link table between `users` and `questions`: its primary key is the pair (`userId`, `questionId`), so a User has at most one status per Question. The seed never deletes Topics or Questions; it sets `retiredAt`.

## Relations

```
users 1 ── * auth_sessions
users 1 ── * email_verification_tokens
users 1 ── * question_progress * ── 1 questions
topics 1 ── * questions (topicId nullable)
questions 1 ── * quiz_options
users 1 ── * questions (ownerId nullable, planned for private questions)
```

## Tables

### `users`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid | PK |
| `email` | text | Not null. Stored trimmed and lowercased. **Unique index.** Check `users_email_lowercase_check`: `email = lower(email)`. |
| `passwordHash` | text | Not null. Argon2id hash. Never returned or logged. |
| `role` | text | Not null, default `'user'`, check in (`'user'`, `'admin'`). |
| `emailVerifiedAt` | timestamptz | **Nullable.** Empty = `Unverified account`; set when a valid `Verification link` is used. Seeded accounts get it from the seed (see "Seed"). Never cleared once set. No index: it is only read together with the row found by `email`. |
| `createdAt` | timestamptz | Not null, default now. |

An `Unverified account` is never deleted automatically (requirement). `auth_sessions` rows are created only for accounts with `emailVerifiedAt` set (login after the check, and the verification endpoint).

### `auth_sessions`

Login sessions (not training Sessions).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK. SHA-256 hash (hex) of the session token. The token itself is only in the cookie. |
| `userId` | uuid | Not null, FK `users.id`, on delete cascade. |
| `expiresAt` | timestamptz | Not null. |
| `createdAt` | timestamptz | Not null, default now. |

Indexes: `userId`; `expiresAt` (to delete expired rows). `expiresAt` is extended at most once per day while the User is active; login and `verify-email` always create a new row with a new token (register does not: it creates no `auth_sessions` row). Expired rows are deleted when they are found during a request and on server start; no scheduler.

### `email_verification_tokens`

One row per email that contains a `Verification link` (first registration, registering again with an unverified email, "Resend email"). The token itself is never stored: the link carries a random token, the table has only its SHA-256 hash (same pattern as `auth_sessions`).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK. SHA-256 hash (hex) of the token. The token (32 random bytes, base64url) exists only in the email link. |
| `userId` | uuid | Not null, FK `users.id`, on delete cascade. |
| `createdAt` | timestamptz | Not null, default now. This is the moment the email was sent. The row is created just before sending and deleted if sending fails, so every row means "an email was sent". |
| `expiresAt` | timestamptz | Not null. `createdAt` + `VerificationLinkTtl` (24 hours, from `config/rate-limits.ts`). The link works while `now < expiresAt` (at exactly 24 hours it does not). |
| `usedAt` | timestamptz | Nullable. Set once, when the link is used (the claim is an atomic `update ... where used_at is null`). The row is kept (history for the daily email count). |

Valid link = the row exists AND `usedAt is null` AND `now < expiresAt` AND it is the **latest** row of that User (no row of the same `userId` with a greater `createdAt`). So a new email makes all older links invalid without touching them. "Latest" is computed by the repository query; the rest is the pure function in `domain/`.

Indexes: `(userId, createdAt)` (latest row of a User); `createdAt` (daily count and cleanup).

Retention: rows with `createdAt` older than 2 days are deleted on server start and whenever a new row is created (one `delete` statement, no scheduler). Two days keep the 24-hour email count correct. `users` rows of unverified accounts stay.

Per-email and per-IP rate limits (60 seconds, 5 per hour) are NOT derived from this table: they must also work for emails that have no account (the answer must not show which emails are registered), so they live in memory (see [backend.md](backend.md)). The table is used for the validity of links and for the daily email count (`EMAIL_DAILY_LIMIT`, default 250: the number of rows with `createdAt` in the last 24 hours; decided by the owner).

### `topics`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid | PK |
| `slug` | text | Not null. **Unique index.** Matching key for the seed. |
| `nameUk`, `nameEn` | text | Not null. |
| `descriptionUk`, `descriptionEn` | text | Not null, default `''` (one seed Topic has none). |
| `quizEnabled` | boolean | Not null, default false. |
| `sortOrder` | integer | Not null. Position in `seed.json`, so the Dashboard order is stable. |
| `retiredAt` | timestamptz | Nullable. Set by the seed when the Topic is missing from `seed.json`, cleared when it reappears. Public queries filter `retiredAt is null`. |

### `questions`

One table for public and (later) private questions (see the ownership decision).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid | PK |
| `slug` | text | Nullable. **Unique index** (several nulls are allowed). Required for seeded public questions. Matching key for the seed. |
| `visibility` | text | Not null, default `'public'`, check in (`'public'`, `'private'`). |
| `ownerId` | uuid | Nullable, FK `users.id`. Empty for seeded public questions; a public question may have an owner (public question requests feature). |
| `topicId` | uuid | Nullable, FK `topics.id`. Empty for future personal questions (they get `collectionId` with that feature). |
| `promptUk`, `promptEn` | text | Not null. The database enforces only `NOT NULL` (no `CHECK` for non-empty); non-empty texts are enforced by the seed validation (`db/seed-data.ts`, `trim().min(1)`). |
| `answerUk`, `answerEn` | text | Not null. Same as above: `NOT NULL` in the database, non-empty by the seed validation. |
| `explanationUk`, `explanationEn` | text | Nullable. The seed uses `""` for "none"; the seed loader stores `null`. |
| `sortOrder` | integer | Not null. Position in `seed.json` (stable fallback order). |
| `retiredAt` | timestamptz | Nullable. Set by the seed when the Question is missing from `seed.json`, cleared when it reappears. Public queries filter `retiredAt is null`; progress rows are kept. |
| `createdAt` | timestamptz | Not null, default now. |

Checks: `questions_public_has_slug_and_topic_check` (`visibility <> 'public' or (slug is not null and topic_id is not null)`). There is no check on `ownerId`: a public question may have an owner (the earlier `questions_public_has_no_owner_check` was dropped in migration `0001`). Indexes: `topicId`; `(visibility, topicId)` for public queries.

### `quiz_options`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid | PK |
| `questionId` | uuid | Not null, FK `questions.id`, on delete cascade. |
| `textUk`, `textEn` | text | Not null. |
| `isCorrect` | boolean | Not null. |
| `position` | integer | Not null. Seed order; the order sent to the client is shuffled per Session. |

Indexes: `questionId`; **partial unique index** on `questionId` where `isCorrect` (at most one correct option per Question). "At least 2 options and exactly one correct for quiz-enabled Topics" is checked by the seed validation, not by the database.

### `question_progress`

| Column | Type | Rules |
| --- | --- | --- |
| `userId` | uuid | Not null, FK `users.id`, on delete cascade. |
| `questionId` | uuid | Not null, FK `questions.id`, on delete cascade. |
| `status` | text | Not null, check in (`'known'`, `'unknown'`, `'for_review'`). `New` = no row; `Skipped` is never saved. |
| `statusUpdatedAt` | timestamptz | Not null. The date the status was set; the current status is calculated from it on read. |

Primary key: `(userId, questionId)` (so "answer again" is an upsert that resets the date). Index: `questionId`.

### `training_sessions`

One finished Session of a User, for the History page. Columns: `id` (uuid, key), `userId` (cascade on delete), `mode` (`self_check` or `quiz`), `topicIds` (uuid array, no foreign key: Topics are retired, never deleted), `knownCount`, `unknownCount`, `forReviewCount`, `skippedCount`, `finishedAt`. Index on (`userId`, `finishedAt`). Rows older than 30 days are deleted when the User saves or reads the history. The name differs from `auth_sessions`, the login table.

## Calculated, not stored

- Current status of a Question for a User: `domain/decay.ts` from `status`, `statusUpdatedAt`, `KNOWLEDGE_TTL_DAYS`, `REVIEW_TTL_DAYS`.
- `reviewedCount` (rows of the User in the Topic), `readinessPercent` (decayed `known` / questions in Topic, rounded half up with integer arithmetic; a Topic with 0 questions gives 0, no division by zero). Only questions with `retiredAt is null` are counted.
- Training Sessions and `Session Result`: not stored.
- Whether a `Verification link` works: `domain/` function from the row (`usedAt`, `expiresAt`, is-latest flag) and `now`.

## Seed (`data/seed.json`)

Facts about the current file (read from the file):

- Top-level keys: `topics`, `questions`, `sampleUsers`.
- `topics[]`: `slug`, `name {uk,en}`, `description {uk,en}` (empty strings allowed), `quizEnabled`. 4 Topics: `javascript`, `react`, `sql-databases` (quiz on), `http-web-security` (quiz off).
- `questions[]`: `slug`, `topicSlug`, `prompt {uk,en}`, `answer {uk,en}`, `quizOptions[]`, `explanation {uk,en}` (may be empty strings). A quiz option is **flat**: `{ uk, en, isCorrect }`. For a Topic without quiz, `quizOptions` is `[]`.
- `sampleUsers[]`: `{ role, progress[] }` with no email or password; `progress[]` items are `{ topicSlug, questionSlug, status, statusUpdatedDaysAgo }`.
- Mismatch to note: `requirements.md` section 6 describes a quiz option as `text {uk,en}` + `isCorrect`; the seed has `uk`/`en` directly on the option. The database follows the requirements (`textUk`, `textEn`); the seed loader maps the flat form. The analyst may align the wording later.

Seed behaviour: validate the whole file with Zod; upsert Topics and Questions by `slug`; for each seeded Question replace its `quiz_options` (nothing references an option, so progress is safe); create the test user (`SEED_USER_EMAIL`, `SEED_USER_PASSWORD`) and the admin (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`) if missing, with `emailVerifiedAt = now` (seeded accounts are never `Unverified account`); for a seeded email whose account already exists with `emailVerifiedAt` empty (created by an earlier seed run, before the verification migration), the seed sets `emailVerifiedAt = now` too. This is the only change the seed makes to an existing account (it still does not touch its role or password). Accepted edge: if a seed pair is configured later and a stranger already registered that email, that account becomes verified; the seed emails belong to the owner, so this is low risk; if a pair is not configured, skip that account and log a warning; apply `sampleUsers[role=user].progress` once, when the test user is created, with `statusUpdatedAt = now - statusUpdatedDaysAgo * 24h`. A Topic or Question missing from `seed.json` gets `retiredAt = now` (if not already set; for Questions only seeded ones: public, no owner, with a slug) and `retiredAt` is cleared when it reappears; nothing is deleted and progress rows are kept.

## `registration_codes` (decided 2026-12-14, not implemented yet)

One row per sent code. No foreign key: the User does not exist yet.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `attemptId` | uuid | The `Registration attempt`; "Resend code" adds a row with the same value |
| `email` | text | Lowercase |
| `codeHash` | text | SHA-256 of the code; the code is never stored |
| `createdAt`, `expiresAt` | timestamptz | `expiresAt` = `createdAt` + 15 minutes |
| `usedAt` | timestamptz | Nullable |
| `failedAttempts` | integer | Default 0, at most 5 |

Indexes: `(attemptId, createdAt)`, `(createdAt)`. Only the latest row of an attempt works. Rows older than 2 days are deleted on server start and when a row is created.

`users` keeps its columns. `email_verification_tokens` is dropped by a migration one release after the new routes are live, so that the release can be rolled back. Existing `Unverified account` rows are not deleted.

## Migration for email verification

Current state (checked on 2026-11-29):

- Migration `apps/api/drizzle/0002_married_shotgun.sql` exists (added in commit `c3d766e`, generated by `drizzle-kit`). It does three things: `CREATE TABLE email_verification_tokens` (`id` text PK, `user_id` uuid FK to `users.id` on delete cascade, `created_at` default now, `expires_at`, `used_at` nullable); `ALTER TABLE users ADD COLUMN email_verified_at` (timestamptz, nullable, no default); two indexes on the new table (`(user_id, created_at)` and `(created_at)`). There is no backfill in SQL: the seed sets `emailVerifiedAt` of the seeded accounts on the next start (migrations run before the seed, and the server listens only after both).
- `0002` was added as a new migration; commit `c3d766e` touches only `0002`, the snapshot and the journal in `apps/api/drizzle/`, not `0000` or `0001` (rule: migrations are only added, never edited after release).
- In git, `0000`, `0001` and `0002` are in `origin/develop`; `git log origin/master -- apps/api/drizzle` (local ref, last fetch) also lists `6e2d100` and `c3d766e`, so the files are in `master` too.
- Applied on the Neon `dev` branch: the owner saw `users.email_verified_at` and the table `email_verification_tokens` there (Neon and DBeaver).
- The Neon `production` branch gets all three migrations on the first successful start of the deployed server, because pending migrations run on every start before the seed. Whether that has already happened is not recorded here.
- No accounts existed without the seed before the register endpoint was implemented, so no real User is affected by the new column being empty (the seed marks its accounts as verified on the next start).
