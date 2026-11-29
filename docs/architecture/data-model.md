# Data model

Decisions that affect the model are in [decisions.md](decisions.md) (storage, authentication, email verification, question ownership, decay on read, no stored Sessions, seeding, data model approval).

> **Status of the email verification changes (users.emailVerifiedAt, email_verification_tokens):** decided on 2026-11-29 and implemented in the backend: schema in `db/schema.ts`, migration `0002_married_shotgun` (not applied by the assistant; it runs on the next server start), seed rule in `db/seed.ts`. The frontend is not done.

PostgreSQL on Neon, accessed with Drizzle ORM. Table names are plural `snake_case`; in TypeScript the columns are `camelCase` (shown below as in code). Primary keys are `uuid` with `gen_random_uuid()`, except where noted. Timestamps are `timestamptz`.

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
| `promptUk`, `promptEn` | text | Not null, not empty. |
| `answerUk`, `answerEn` | text | Not null, not empty. |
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

## Migration for email verification

- Needs a **new migration** (next number after `0001`, generated with `drizzle-kit generate`): `ALTER TABLE users ADD COLUMN email_verified_at timestamptz` (nullable, no default) and `CREATE TABLE email_verification_tokens` with the two indexes. No backfill in SQL: the seed sets `emailVerifiedAt` of the seeded accounts on the next start (migrations run before the seed, and the server listens only after both).
- Facts checked in git on 2026-11-29: migrations `0000` and `0001` are in `origin/develop` (the last commit that touches `apps/api/drizzle/` there is `6e2d100`); `git log origin/master -- apps/api/drizzle` shows no commit, so they are not in `master` and not released to production.
- Rule from the migration decision: "migrations are only added, never edited after release". Editing `0000`/`0001` would also be allowed by the Step 5.5 precedent (not released), but it breaks every database where they were already applied, and the seed has probably run on the owner's Neon dev branch. Decision: **a new migration** in any case, `0000` and `0001` stay unchanged. Still open (it does not change the plan): whether `0000`/`0001` are already applied in the owner's Neon (dev branch, or the main branch used by Render); the owner has not confirmed it.
- No accounts existed without the seed before the register endpoint was implemented, so no real User is affected by the new column being empty (the seed marks its accounts as verified on the next start).
