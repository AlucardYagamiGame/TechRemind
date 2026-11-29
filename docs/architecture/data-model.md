# Data model

Decisions that affect the model are in [decisions.md](decisions.md) (storage, authentication, question ownership, decay on read, no stored Sessions, seeding, data model approval).

PostgreSQL on Neon, accessed with Drizzle ORM. Table names are plural `snake_case`; in TypeScript the columns are `camelCase` (shown below as in code). Primary keys are `uuid` with `gen_random_uuid()`, except where noted. Timestamps are `timestamptz`.

## Relations

```
users 1 ── * auth_sessions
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
| `createdAt` | timestamptz | Not null, default now. |

### `auth_sessions`

Login sessions (not training Sessions).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK. SHA-256 hash (hex) of the session token. The token itself is only in the cookie. |
| `userId` | uuid | Not null, FK `users.id`, on delete cascade. |
| `expiresAt` | timestamptz | Not null. |
| `createdAt` | timestamptz | Not null, default now. |

Indexes: `userId`; `expiresAt` (to delete expired rows). `expiresAt` is extended at most once per day while the User is active; login and register always create a new row with a new token. Expired rows are deleted when they are found during a request and on server start; no scheduler.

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

## Seed (`data/seed.json`)

Facts about the current file (read from the file):

- Top-level keys: `topics`, `questions`, `sampleUsers`.
- `topics[]`: `slug`, `name {uk,en}`, `description {uk,en}` (empty strings allowed), `quizEnabled`. 4 Topics: `javascript`, `react`, `sql-databases` (quiz on), `http-web-security` (quiz off).
- `questions[]`: `slug`, `topicSlug`, `prompt {uk,en}`, `answer {uk,en}`, `quizOptions[]`, `explanation {uk,en}` (may be empty strings). A quiz option is **flat**: `{ uk, en, isCorrect }`. For a Topic without quiz, `quizOptions` is `[]`.
- `sampleUsers[]`: `{ role, progress[] }` with no email or password; `progress[]` items are `{ topicSlug, questionSlug, status, statusUpdatedDaysAgo }`.
- Mismatch to note: `requirements.md` section 6 describes a quiz option as `text {uk,en}` + `isCorrect`; the seed has `uk`/`en` directly on the option. The database follows the requirements (`textUk`, `textEn`); the seed loader maps the flat form. The analyst may align the wording later.

Seed behaviour: validate the whole file with Zod; upsert Topics and Questions by `slug`; for each seeded Question replace its `quiz_options` (nothing references an option, so progress is safe); create the test user (`SEED_USER_EMAIL`, `SEED_USER_PASSWORD`) and the admin (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`) if missing; if a pair is not configured, skip that account and log a warning; apply `sampleUsers[role=user].progress` once, when the test user is created, with `statusUpdatedAt = now - statusUpdatedDaysAgo * 24h`. A Topic or Question missing from `seed.json` gets `retiredAt = now` (if not already set; for Questions only seeded ones: public, no owner, with a slug) and `retiredAt` is cleared when it reappears; nothing is deleted and progress rows are kept.
