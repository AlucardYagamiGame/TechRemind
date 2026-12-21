# Backend (`apps/api`)

Express 5 + TypeScript, PostgreSQL (Neon) through Drizzle ORM and `pg`. Decisions: [decisions.md](decisions.md). Tables: [data-model.md](data-model.md).

## Structure

```
apps/api/
  drizzle/                 generated SQL migrations (committed)
  drizzle.config.ts
  src/
    server.ts              createApp(options), export const app (no database routes), serveFrontend, import.meta.main; wires middleware and routers only
    config/env.ts          reads and validates environment variables (Zod), defaults for the TTLs; email variables (see "Email verification")
    config/rate-limits.ts  all rate-limit values in one place (also the login limit, the email limits and the `Verification code` lifetime and attempts)
    db/
      schema.ts            Drizzle tables; imports nothing from the project
      client.ts            pg Pool + drizzle instance
      migrate.ts           applies migrations (runMigrations)
      migrate-cli.ts, seed-cli.ts  entry files of `npm run db:migrate` / `db:seed`
      seed-data.ts         pure part of the seed: Zod validation of data/seed.json, mapping to rows, seed account rules (no database)
      seed.ts              reads data/seed.json, upserts content in one transaction, creates seeded accounts
    http/
      errors.ts            AppError (plain class, no parameter properties) and error codes
      error-middleware.ts  one place that builds the JSON error format (also 413 `payload_too_large` for a too large body)
      safe-error-log.ts    the one function that decides what of an unexpected error may be logged (`logError`); see "Logging" in Rules
      validate.ts          Zod -> error format helper
      rate-limit.ts        the general limiter of /api (120 per minute per IP)
      origin-check.ts      Origin check on state-changing requests
      authentication-middleware.ts   who is calling: reads the login cookie for the other routers (`createOptionalUser`); the auth router reads it itself
      authorization-middleware.ts    what the caller may do: `requireUser` (401 for a Guest), `requireAdmin` (403)
    auth/        router.ts, service.ts, repository.ts, password.ts (hashPassword, verify)
                 limiters.ts (login and email limiters and their key builders; one place, so the reset after registration uses the same key)
                 registration-service.ts, registration-code-repository.ts (codes, daily cap, cleanup; see "Registration and email"), token.ts, turnstile.ts (the Human check)
                 avatar-router.ts, avatar-service.ts, cloudinary.ts (the profile photo: signing the upload and deleting the file; plain `fetch` and `crypto`, no SDK)
                 schemas.ts (Zod bodies), session-cookie.ts (cookie name, options, reading the Cookie header by hand)
    email/       send-email.ts (EmailSender type, Brevo sender, log-only sender), templates.ts (uk and en texts, pure)
    test-support/ in-memory repositories, fake sender and a ready test app for the auth tests; recording-db.ts (Drizzle on a fake pg client that records the SQL, for repository tests) (not in the build)
    topics/      router.ts, service.ts, repository.ts (the Topics list is loaded once per process, see the decision on the public content cache)
    collections/ router.ts, service.ts, repository.ts (Collections), question-router.ts and question-service.ts (private Questions: routes and rules), question-repository.ts (private Questions: list, find, insertMany, update, delete, listPromptsByOwner), schemas.ts (private Collections, every signed-in User; see "Private Collections"), import-router.ts and import-service.ts (the Import file: preview, confirm and the AI fix), gemini.ts (the Gemini client: plain `fetch`, no SDK), import-cleaner.ts (AI cleaning of an import text: the instruction, the answer check, the word check). Every repository function takes the owner id; a Question query also filters on the Collection and `visibility = 'private'`, and `insertMany` locks the Collection row and checks the limit in one transaction
    sessions/    router.ts, service.ts, repository.ts (public Topics, Questions and quiz options are loaded once per process and filtered in memory), schemas.ts (Zod body)
    progress/    router.ts, service.ts, repository.ts, schemas.ts (Zod params and body)
    domain/      decay.ts, queue.ts, percent.ts, readiness.ts, verification-code.ts   pure functions, no DB, no Express
                 collection-text.ts (the Import file parser, `formatCollectionText`, `looksLikeQuestions`), duplicate.ts (text normalising and the exact `Duplicate` check), source-words.ts (`isTakenFromSource`, the word check of AI cleaning)
```

Tests sit next to the code (`*.test.ts`).

## Rules

- Layers: router (HTTP, validation) -> service (use case, calls domain) -> repository (the only place with SQL/Drizzle). Routers have no SQL and no business rules; repositories have no business rules.
- Business rules live only in `domain/`, one function per rule: `effectiveStatus` (decay), `buildQueue` (priority and no duplicates; random source is a parameter so tests are deterministic), `roundPercent` (half up, integer arithmetic), `readinessPercent` (integer half up; 0 questions gives 0), `isVerificationLinkValid` (not used, not expired, is the latest; expiry `now < expiresAt`; plus `verificationLinkExpiresAt(sentAt, ttlHours)`). They get `now` and the TTLs as arguments.
- Decay is applied by services on rows returned by repositories; it is not repeated in SQL.
- All routes are under `/api`. Every input is validated with Zod. Errors use the format in [decisions.md](decisions.md) (`{ error: { code, message, fields? } }`), produced by one error middleware.
- Node.js runs `.ts` files directly: relative imports use the `.ts` extension, only erasable syntax (no `enum`, `namespace`, parameter properties).
- Startup (only under `import.meta.main`): validate env -> apply migrations -> run the seed -> build the repositories, services and the auth router -> cleanup (`cleanupOldTokens()`, expired `auth_sessions`; a failure is logged and does not stop the start) -> listen on `createApp({ authRouter, webDist, isProduction })`. Importing `app` in tests never touches the database or the seed: the exported `app` is `createApp()` without database routes, and tests build their own app with in-memory fakes (`test-support/`).
- Development: Node.js runs the TypeScript file directly (`node --watch --env-file-if-exists=../../.env`). `npm run build` compiles it to `dist/`.
- Production: `npm start` runs `dist/server.js`. Express also serves the built frontend from `apps/web/dist` (`serveFrontend`); every non-`/api` GET request for a page gets `index.html` (SPA fallback). A request for a missing file (the path has an extension or starts with `/.well-known/`) gets 404, so crawlers and Lighthouse never receive HTML in place of `robots.txt`, `llms.txt` or an ARD manifest; a client route must therefore not contain a dot. Files under `/assets` have a content hash in the name and are sent with `Cache-Control: public, max-age=31536000, immutable`; everything else, `index.html` included, is revalidated on every visit. `robots.txt` and `llms.txt` live in `apps/web/public/`. The port comes from `PORT`, then `API_PORT`, then `3001`.
- `app.set('trust proxy', 1)` on Render. `GET /api/version` must not use the database (health check).
- In production every response (API and frontend) carries `Strict-Transport-Security: max-age=31536000`, set first in `createApp`. Development and tests send no such header.
- **Logging.** An unexpected error is never passed to `console.error` as it is. drizzle-orm's `DrizzleQueryError` carries the SQL AND the query parameters in its message and stack (a password hash, a token hash, an email), and pg errors carry `detail` (`Key (email)=(...) already exists`). The one function `logError(label, error)` in `http/safe-error-log.ts` writes only: the class name, the SQL text without parameters (for a query error), the message (never for a query error), the pg `code`, `constraint`, `table` and `column`, the cause (same rules, at most 3 levels) and the stack frames (without the stack header, which repeats the message). It never writes `params`, `detail` or any other property. Every place that logs an unexpected error uses it: the error middleware, the start block of `server.ts` (database setup, cleanup), `db/migrate-cli.ts`, `db/seed-cli.ts` and the pool error handler in `db/client.ts`. A pg message can in rare cases hold a value (for example `invalid input syntax for type uuid: "..."`); the API validates input before it reaches such columns, so this is accepted. The email code logs fixed strings only.
- The `argon2`, `express-rate-limit` dependencies come from the authentication decision; `drizzle-orm`, `pg`, `zod` (and dev `drizzle-kit`, `@types/pg`) from the data and validation decisions. Email sending (Brevo) and the Gemini client use plain `fetch` with `AbortSignal.timeout`: **no new dependency**. The Gemini client logs fixed reasons only (timeout, network error, HTTP status, an unreadable answer), never the text or the key.

## Environment variables

| Name | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | Neon connection string | none; required when `NODE_ENV=production`, optional in development |
| `DATABASE_URL_TEST` | Neon test branch, integration tests only | tests skipped when unset |
| `KNOWLEDGE_TTL_DAYS` | `Known` -> `For Review` | `14` |
| `REVIEW_TTL_DAYS` | `Known` / `For Review` -> `Unknown` | `30` |
| `AUTH_SECRET` | Server secret for the HMAC of `Verification code`s, at least 32 characters (Render generates it). Changing it stops the codes already sent. Sessions do not use it | in development a random one per start (codes stop working after a restart); required when `NODE_ENV=production` |
| `TURNSTILE_SECRET_KEY` | Secret key of the Cloudflare Turnstile widget (the Human check), never sent to the browser. The public site key is `VITE_TURNSTILE_SITE_KEY`, read by the frontend at build time (set it in the Render dashboard; the root `.env` does not reach Vite) | none outside production (the check then answers `503 captcha_unavailable`); required when `NODE_ENV=production` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_UPLOAD_PRESET` | Profile photo storage. Optional: all four or none (a partial set is a validation error). Without them the photo endpoints answer 503 `avatar_unavailable`; production starts anyway. The name and the preset may contain only letters, digits, `-` and `_`. The secret is never sent to the browser or logged. | empty |
| `PORT`, `API_PORT` | port | `3001` |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` | seeded test user (role `user`) | none; if not set the account is skipped and a warning is logged |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | seeded admin (role `admin`) | none; if not set the account is skipped and a warning is logged |
| `NODE_ENV` | Strict enum `development`, `test` or `production`: any other value (for example `prod`, `Production`) is a validation error and the server does not start, so a typo cannot silently switch the production rules off. An empty value counts as not set. `production` turns on the `__Host-auth` cookie, the strict Origin check and makes `DATABASE_URL`, `BREVO_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL` and `TURNSTILE_SECRET_KEY` required (the server exits without them). Set explicitly in `render.yaml` | `development` |
| `BREVO_API_KEY` | Brevo API key (secret). In development, when not set, emails are not sent: the message with the code is written to the log | none; required when `NODE_ENV=production` |
| `EMAIL_FROM` | Sender address of the emails (the mailbox verified in Brevo) | none; required when `NODE_ENV=production`; in development the log-only sender ignores it |
| `EMAIL_FROM_NAME` | Sender display name | `TechRemind` |
| `APP_BASE_URL` | Public address of the site. Not used by any email since the `Verification link` was removed; still validated (no trailing slash, `https://` in production) and still required in production | `http://localhost:5173` in development; required when `NODE_ENV=production` |
| `EMAIL_DAILY_LIMIT` | Maximum emails with a `Verification code` in any 24 hours, below the Brevo free limit (about 300 per day; the real number is not yet confirmed). One of the two environment variables for limits (with `AI_DAILY_LIMIT`): all other limit values are constants | `250` |
| `GEMINI_API_KEY` | Google AI Studio key for the AI fix of the Import (secret, never sent to the browser or logged). Optional: without it `POST .../import/clean` answers 503 `ai_unavailable` and production starts anyway | empty |
| `GEMINI_MODEL` | Gemini model of the AI fix; only lowercase letters, digits, `.` and `-` | `gemini-3.8-flash` |
| `DEEPL_API_KEY` | DeepL API key for "Generate translations" (a free key ends in `:fx` and uses `api-free.deepl.com`). Optional: without it `POST .../translate` answers 503 `translation_unavailable` | empty |
| `AI_DAILY_LIMIT` | Maximum AI fixes in any 24 hours for the whole app, below the Gemini free limit (the real number is not yet confirmed) | `100` |

`.env.example` lists every variable with fake values (example: `BREVO_API_KEY=xkeysib-fake-key-for-example`, `EMAIL_FROM=sender@example.com`, `APP_BASE_URL=http://localhost:5173`). Secrets only from environment variables, never in code or logs.

The `dev` and `start` scripts of `apps/api` run Node with `--env-file-if-exists=../../.env` (npm runs workspace scripts with cwd `apps/api`, also when started from the root). The root `.env` is loaded when it exists; when it does not (Render), the app starts with the real environment variables. Variables already set in the environment win over `.env`. Vitest does not use this flag, so tests are not affected.

## API endpoints

Keep this section up to date. Status: `GET /api/version`, the `/api/auth/*` endpoints (register/request-code, register/check-code, register/complete, password-reset/request-code, password-reset/check-code, password-reset/complete, login, logout, me), `GET /api/topics`, `POST /api/sessions`, `GET /api/sessions/shortcuts`, `POST /api/sessions/shortcut`, `PUT /api/progress/:questionId` the `/api/training-sessions` endpoints and `GET /api/admin/stats` are implemented; `GET /api/topics` adds `reviewedCount` and `readinessPercent` for a logged-in User. Bodies are JSON. "Auth" = needs a logged-in User. Both languages are returned as `{ uk, en }`.

| Method | Path | Auth | Description | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/contact` | User | Emails `{ topic: "support" \| "feedback", message }` (1–450 characters) to the work address, 3 an hour per account (the limiter key is the logged-in User, not the IP address) | `204` | `400 validation_error`, `401 unauthorized`, `429 too_many_requests`, `email_send_failed` |
| GET | `/api/version` | no | API name and version (health check) | `200 { "name": "api", "version": "0.1.0" }` | |
| POST | `/api/auth/register/request-code` | no | Body `{ email, language, attemptId?, turnstileToken }` (`language` is `'uk'` or `'en'`, used for the email text; `turnstileToken` is the token of the Human check, checked first). Sends a 6-digit `Verification code`; creates no account and sets no cookie. A known `attemptId` of the same email is "Resend code"; any other starts a new attempt | `200 { attemptId }` | 400 `validation_error`, 400 `captcha_failed`, 409 `email_taken` (verified account), 429 `too_many_attempts`, 502 `email_send_failed`, 503 `email_daily_limit_reached`, 503 `captcha_unavailable` |
| POST | `/api/auth/register/check-code` | no | Body `{ attemptId, code }`. The code is not used up | `204` | 400 `validation_error`, 400 `invalid_or_expired_code` |
| POST | `/api/auth/register/complete` | no | Body `{ attemptId, code, password }`. Creates the verified User and the session in one transaction | `201 { user }` + cookie | 400 `validation_error`, 400 `invalid_or_expired_code`, 409 `email_taken` |
| POST | `/api/auth/password-reset/request-code` | no | Same body, Human check and email limiters as `register/request-code`. Answers the same for a known and an unknown email; the email is sent in the background and only for a verified account | `200 { attemptId }` | 400 `validation_error`, 429 `too_many_attempts`, 503 `email_daily_limit_reached` |
| POST | `/api/auth/password-reset/check-code` | no | Body `{ attemptId, code }`; the code must be a `reset` code. The code is not used up | `204` | 400 `validation_error`, 400 `invalid_or_expired_code` |
| POST | `/api/auth/password-reset/complete` | no | Body `{ attemptId, code, password }`. Saves the new password, ends all sessions of the User and creates a new one in one transaction | `200 { user }` + cookie | 400 `validation_error`, 400 `invalid_or_expired_code` |
| POST | `/api/auth/login` | no | Body `{ email, password }`. Unknown email: the password is still verified against a dummy Argon2 hash (same response time). A wrong password and an `Unverified account` give the same generic error | `200 { user }` | 400, 401 `invalid_credentials`, 429 `too_many_attempts` |
| POST | `/api/auth/logout` | no | Deletes the `auth_sessions` row, clears the cookie | `204` | |
| GET | `/api/auth/me` | optional | Current User | `200 { user: { email, role, avatarUrl } }` or `200 { user: null }` for a Guest | |
| POST | `/api/profile/avatar/sign` | yes | Signs an upload of the profile photo to Cloudinary. The public id is fixed: `avatars/<userId>`, so a new photo replaces the old one | `200 { upload: { cloudName, apiKey, uploadPreset, publicId, timestamp, signature, overwrite, invalidate } }` (never the secret) | 401, 429, 503 `avatar_unavailable` |
| PUT | `/api/profile/avatar` | yes | Body `{ version }` (a positive integer, the `version` Cloudinary returned). The server builds the address itself and stores it; a URL from the client is never stored | `200 { avatarUrl }` | 400, 401, 429, 503 |
| DELETE | `/api/profile/avatar` | yes | Deletes the file in Cloudinary (a signed `destroy`; an already missing file is fine), then clears `avatarUrl`. If Cloudinary fails, the address stays | `204` | 401, 429, 503 |
| GET | `/api/topics` | optional | All Topics. Guest: `slug, name, description, quizEnabled, questionCount`. User: also `reviewedCount, readinessPercent` | `200 { topics: [...] }` | |
| POST | `/api/sessions` | optional | Body `{ mode: 'self_check' \| 'quiz', topicSlugs: string[], count: number }`. Bounds (Zod): `topicSlugs` unique, 1 to 20 items, each at most 100 characters; `count` integer within `1..available`, at most 500. Builds the queue (User: priority order; Guest: random). Stores nothing. Retired Topics and Questions are ignored. Later it will also accept a collection reference | `200 { questions: [...] }` (each item has its own `mode`) | 400 `validation_error` (empty or duplicate Topics, `count` outside `1..available`), 400 `quiz_not_enabled`, 404 `not_found` (unknown Topic), 429 `too_many_requests` |
| GET | `/api/sessions/shortcuts` | optional | Counts for the Dashboard cards. A Guest gets zeros | `200 { unknownCount, forReviewCount, hasProgress }` (`hasProgress`: the User has any Question that is not `New`; statuses include decay) | 429 `too_many_requests` |
| POST | `/api/sessions/shortcut` | optional | Body `{ kind: 'warmup' \| 'review' }`, always `self_check`, stores nothing. `warmup`: up to 5 random `Unknown` Questions from all Topics; a Guest, or a User without `Unknown` ones, gets up to 5 random Questions. `review`: up to 20 random `For Review` Questions, User only | `200 { questions: [...] }` | 400 `validation_error`, 401 `unauthorized` (`review` as a Guest), 404 `not_found` (nothing to put in the Session), 429 `too_many_requests` |
| GET | `/api/progress/activity` | yes | | `200 { days: [{ date, count }], topics: [{ id, name, known, total, fadesToday, fadesNext7, practisedDaysAgo }], practisedToday }`; `days` are the UTC days of the last year with answers; `topics` only those with progress; `known` is the decayed count now, `fadesToday` and `fadesNext7` how many of them drop out within 1 and 7 days | 401 `unauthorized` |
| PUT | `/api/progress/:questionId` | yes | `:questionId` is the question `id` (uuid) of a public, not retired Question, or of a private Question of the caller (a private Question of another account is `404`). Body `{ status: 'known' \| 'unknown' \| 'for_review' }`; sets the status and its date to now (idempotent upsert) | `200 { questionId, status, statusUpdatedAt }` | 400 (also a non-uuid id), 401 `unauthorized`, 404 `not_found` |

### Private Collections (decided 2026-12-17)

Status: the five `/api/collections` and `/api/collections/:id` endpoints are implemented (`collections/router.ts`, `service.ts`, `schemas.ts`, `repository.ts`), active when a database is configured. For now `GET /api/collections/:id` returns only `{ collection }` (the questions come with the question endpoints) and the list has no `reviewedCount` and `readinessPercent` yet. The question endpoints (list, add, edit, delete) are implemented (`collections/question-router.ts`, `question-service.ts`). A duplicate prompt is checked in both languages against all the owner's private Questions (exact match after normalising). The list of a Collection's Questions is `GET /api/collections/:id/questions` with no `status` yet (progress comes later), and `GET /api/collections/:id` stays `{ collection }`. The import endpoints (`POST /api/collections/:id/import/preview`, `/confirm` and `/clean`) are implemented (`collections/import-router.ts`, `import-service.ts`). Both parse the file on the server and compare each prompt, in the language of the file only, with all the owner's private Questions and with earlier items of the same file. `preview` writes nothing and returns every item with a `verdict`. `confirm` refuses a file with format errors (`400 validation_error`), adds the `ok` items through `insertMany` and returns `{ added, skipped: [{ line, reason }] }`; the duplicate check is not in the same transaction as the insert. Both give `409 limit_reached` when the file has more items than one import allows (User 100, Admin 200) or would pass the Collection limit, and share the write limiter. The web client maps `limit_reached`, `title_taken` and `duplicate_question` to the generic error text until the Collections screens exist.

All routes need a login (every signed-in User, opened on 2026-12-20): a Guest gets `401 unauthorized`. A foreign id, or a Question that is not in that Collection, gets `404 not_found`. A non-uuid id gets `400`. Writes (`POST`, `PUT`, `DELETE`) share one limiter (60 per minute per account, keyed by the logged-in User like the contact limiter, `config/rate-limits.ts`); reading is not limited. The title is trimmed and the body accepts only `title` (unknown fields give `400`). Limits (constants in `config/collection-limits.ts`): User 20 Collections, 100 Questions per Collection, 100 items per import; Admin 50, 200, 200; 5,000 characters per field. Over a limit: `409 limit_reached`.

| Method | Path | Body | Success | Errors (besides the common ones) |
| --- | --- | --- | --- | --- |
| GET | `/api/collections` | | `200 { collections: [{ id, title, questionCount, translated: { uk, en }, reviewedCount, readinessPercent, updatedAt }] }` | |
| POST | `/api/collections` | `{ title }` | `201 { collection }` | 400, 409 `title_taken`, 409 `limit_reached` |
| GET | `/api/collections/:id` | | `200 { collection, questions: [{ id, prompt, answer, explanation, status }] }` (texts as `{ uk, en }`, `''` = missing) | 404 |
| PUT | `/api/collections/:id` | `{ title }` | `200 { collection }` | 400, 404, 409 `title_taken` |
| DELETE | `/api/collections/:id` | | `204` | 404 |
| GET | `/api/collections/:id/questions` | | `200 { questions: [{ id, prompt, answer, explanation }] }` (texts as `{ uk, en }`, `''` = missing) | 404 |
| POST | `/api/collections/:id/questions` | `{ prompt: {uk,en}, answer: {uk,en}, explanation?: {uk,en} }` (a language with a prompt needs an answer; at least one language) | `201 { question }` | 400, 404, 409 `duplicate_question` (`fields: { questionId }`), 409 `limit_reached` |
| PUT | `/api/collections/:id/questions/:questionId` | the same fields | `200 { question }` | 400, 404, 409 `duplicate_question` |
| DELETE | `/api/collections/:id/questions/:questionId` | | `204` | 404 |
| POST | `/api/collections/:id/import/preview` | `{ content }` (the file text, within the 100 kB body limit) | `200 { language, items: [{ line, prompt, answer, explanation, verdict: 'ok' \| 'exact' \| 'repeated_in_file' }], errors: [{ line, code }] }`; writes nothing | 400, 404, 409 `limit_reached` |
| POST | `/api/collections/:id/import/confirm` | `{ content, includeDuplicates? }` | `200 { added, skipped: [{ line, reason }] }`; parses and checks again, adds the `ok` items in one transaction; with `includeDuplicates: true` also the `exact` and `repeated_in_file` items, and `skipped` is empty | 400, 404, 409 `limit_reached` (also when the Duplicates would pass the Collection limit) |
| POST | `/api/collections/:id/translate` | | `200 { translated, skipped, duplicates: [{ prompt, language }] }`: fills only the missing language of each Question (or only a missing explanation) with DeepL, saves in one transaction where the target is still empty, then reports Duplicates in the same language (`collections/translate-router.ts`, `translation-service.ts`, `deepl.ts`, `domain/translation-text.ts`) | 404, 409 `limit_reached` (over 100,000 characters at once, nothing is sent), 429 `too_many_requests` (10 per hour per account), 502 `translation_failed`, 503 `translation_unavailable` (no `DEEPL_API_KEY`, DeepL busy or its monthly limit used up) |
| POST | `/api/collections/:id/import/clean` | `{ content }` (at most 30,000 characters) | `200 { content, itemCount, droppedCount }`: the text rearranged by AI as an import text, the number of items in it and the number left out by the word check; writes nothing. The client shows it in the paste area and calls `preview` again | 400 (also text that does not look like questions), 404, 429 `too_many_requests`, 502 `ai_failed`, 503 `ai_unavailable`, 503 `ai_daily_limit_reached` |

New error codes: `limit_reached` (409), `title_taken` (409), `duplicate_question` (409); for the AI fix `ai_failed` (502: a network error, a timeout, a non-2xx answer, an answer of an unknown shape), `ai_unavailable` (503: no `GEMINI_API_KEY` or the Gemini quota is used up, HTTP 429) and `ai_daily_limit_reached` (503). Edits use `PUT`, because `http/origin-check.ts` covers only POST, PUT and DELETE. `POST /api/sessions` now accepts `collectionIds` (implemented): unique uuids, at most 20, together with `topicSlugs` at least one of the two must be given. They are Self-Check only (Quiz gives `400`), need an Admin (a Guest gets `401`, a User `403`), and a Collection that is not the caller's own is `404`. The Questions of the Topics and of the Collections go into one queue. Every session item has `collectionId` (null for a public Question) and `topicSlug` is null for a private Question; its explanation may have one language (`''` for the missing one). `PUT /api/progress/:questionId` also accepts the caller's own private Questions (`canSaveProgress`: public and not retired, or private with `ownerId` equal to the caller); a private Question of another account is `404`. File format and duplicate rules: `docs/features/personal-collections-import.md`.

**AI fix of the Import (decided 2026-12-19).** `POST .../import/clean` is only a fallback: the client offers it when the normal `preview` has format errors or no items, and only after the Admin presses the button. The order on the server: the write limiter and the three AI limiters, the body check, the owner's Collection (404), `looksLikeQuestions` (at least 2 non-empty lines and a line with `?`, otherwise 400 `validation_error` without a Gemini call), the key (503 `ai_unavailable`), then the cleaner. The cleaner sends the text to Gemini (`temperature: 0`, a JSON response schema, thinking off, timeout 60 seconds) with an instruction to rearrange only; checks the answer with Zod; keeps an item only when at least 90% of its words appear in the source text (`isTakenFromSource`); and writes the kept items as canonical import text (`formatCollectionText`). The client never sends parsed items: the fixed text goes through `preview` and `confirm` like any pasted text. The AI fix stays Admin only, also when the Import opens to Users.

Any other `/api` path: JSON 404 `not_found`. A malformed JSON body: 400 `validation_error`. A JSON body over the `express.json()` limit (100 kB): 413 `payload_too_large`. `email` is at most 254 characters.

Error codes added by registration with a code (the full list is in the "Error format" decision): `invalid_or_expired_code` (400), `email_send_failed` (502), `email_daily_limit_reached` (503, the daily cap). `payload_too_large` (413, a body over the size limit, any endpoint) was added later. `too_many_attempts` (429) is reused for the login limit and the email limits. `fields` is used only for `validation_error`. The client translates every code.

Known small information leak, accepted: `request-code` answers `409 email_taken` for a verified email (the requirements ask for it, but every request counts in the email limits, so listing emails is slow). The app holds no personal data beyond an email and training progress.

Question item in a Session: `{ id, slug, topicSlug, mode, prompt, answer, explanation | null, status, options? }`. `id` (uuid) is the key for progress; `slug` is an extra field for public questions (null for questions without one). `status` is the current (decayed) status, `'new'` when there is no record (Guest: always `'new'`). `options` (Quiz only) is `[{ text, isCorrect }]`, shuffled for this Session. For a Question the server picks no language; the client does.

Admin statistics (`src/admin/`): `GET /api/admin/stats` answers `200 { totalUsers, topics: [{ slug, name, userCount }] }` to an Admin, 401 `unauthorized` to a Guest and 403 `forbidden` to a User.

Training history (`src/history/`, Users only, 401 `unauthorized` otherwise). Rows older than 30 days are deleted on the next save or read:

| Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/training-sessions` | `{ mode, topicSlugs, collectionIds, knownCount, unknownCount, forReviewCount, skippedCount }` of a finished Session; `topicSlugs` and `collectionIds` may each be empty but not both | 204 | 400, 404 `not_found` (unknown Topic, or a Collection that is not the caller's) |
| GET | `/api/training-sessions` | | `200 { sessions }`, newest first, each with `id`, `mode`, `topics: [{ slug, name }]`, `collections: [{ id, title }]` (current titles; a deleted Collection is left out), the four counts, `finishedAt` | |
| DELETE | `/api/training-sessions` | | 204, the whole history of the User | |
| DELETE | `/api/training-sessions/:id` | | 204 | 400, 404 `not_found` (also another User's row) |

`PUT /api/progress/...` is the only write used during training; Guests never call it.

Rate limits (`express-rate-limit`, in memory; all values in one file `config/rate-limits.ts`):

| Limit | Key | Value | Over the limit |
| --- | --- | --- | --- |
| General, all of `/api` | IP | 120 requests per minute | 429 `too_many_requests` |
| `POST /api/sessions`, `GET /api/sessions/shortcuts`, `POST /api/sessions/shortcut` | IP | 60 requests per minute | 429 `too_many_requests` |
| `POST /api/auth/login`, limiter `loginFailed` | IP + trimmed lowercase email | 5 failed attempts (`401 invalid_credentials`) per 15 minutes | 429 `too_many_attempts` |
| `POST /api/auth/register/request-code`, limiter `emailPerEmailCooldown` | trimmed lowercase email | 1 request per 60 seconds | 429 `too_many_attempts` |
| same endpoint, limiter `emailPerEmailHour` | trimmed lowercase email | 5 per hour | 429 `too_many_attempts` |
| `POST /api/collections/:id/import/clean`, limiter `aiCleanRateLimit` | logged-in User | 10 per hour | 429 `too_many_requests` |
| same endpoint, limiter `aiCleanAppRateLimit` | the whole app (one key) | 5 per minute | 429 `too_many_requests` |
| same endpoint, daily limit | the whole app (one key) | `AI_DAILY_LIMIT` per 24 hours (default 100) | 503 `ai_daily_limit_reached` |

`check-code` and `complete` have no limiter of their own: a code allows 5 wrong entries, and the general limit per IP applies.

**Human check (decided 2026-12-15).** `POST /api/auth/register/request-code` first runs `requireHuman` (`auth/router.ts`), after body validation and before the email limiters, the daily cap and the account lookup. It sends `secret`, the `turnstileToken` and the client IP (`remoteip`) to Cloudflare `siteverify` (`auth/turnstile.ts`, `fetch`, timeout 5 seconds, no dependency). A missing, invalid, expired or used token gives 400 `captcha_failed`. A timeout, a network error, a non-2xx or unreadable answer, or a rejected secret gives 503 `captcha_unavailable`: the check fails closed and no email is sent. A refused check is not counted by the email limiters. "Resend code" needs the check too: otherwise one passed check would feed up to 5 emails an hour to one address for as long as the attempt lives. `check-code` and `complete` have no Human check. The token is never stored or logged; the log has only a short reason (timeout, network error, HTTP status, known Cloudflare error codes). The hostname in the answer is not checked, because the secret is bound to the widget.

How the limiters work:

- All of them are `express-rate-limit` v8 (`limit`, `windowMs`), in memory, like the others. Values are constants in `config/rate-limits.ts` (names above), built by factory functions that take the values as arguments, so tests can use small numbers. Only `EMAIL_DAILY_LIMIT` and `AI_DAILY_LIMIT` come from the environment (decided by the owner). The limit values are fixed constants, not environment variables (unlike the decay periods); only the two daily caps are configurable. The AI limits are counted in memory, also the daily one: a restart resets them (accepted, the Gemini quota still stops at its own limit).
- The login key and the email key are built **after** body parsing and Zod validation (invalid requests do not count). The IP part uses `ipKeyGenerator`. The key builders live in `auth/limiters.ts` and are the only place that knows the key format.
- `loginFailed` runs before the handler and refuses with 429 even if the password is correct. The handler marks a failed login in `res.locals`, and the limiter uses `skipSuccessfulRequests` with its own `requestWasSuccessful`. Refusals made by a limiter (429) and successful logins are not counted.
- The two email limiters count every request that passed validation and reached them, including a 409, **except** a request that ends with 502 `email_send_failed` or 503 `email_daily_limit_reached` (owner decision, 2026-11-29): no email was sent, so the User can ask again at once. The limiters read the status of the response after it is sent (`emailNotSent` in `auth/limiters.ts`). A request refused by a limiter (429) stays uncounted.
- Windows of `express-rate-limit` are fixed windows starting at the first request, not sliding: at a window boundary up to twice the limit can pass. Accepted, same as the login limit.
- Counters live in memory and reset on restart or deploy (accepted for the MVP, as before). That is why the daily cap below is counted in the database.
- Reset after registration. A successful `complete` clears `loginFailed` for the key IP + email of that request (the default memory store can only reset an exact key).
- Brevo daily limit protection (decided: option C, count in the database), see "Registration and email" below.

Auth sessions: `expiresAt` is extended at most once per day; login and `register/complete` always issue a new token. An `auth_sessions` row is created only for a verified account.

Cookie: name `__Host-auth` in production (`NODE_ENV=production`) and `auth` otherwise; HTTP-only, `SameSite=Lax`, `Path=/`, `Secure` in production, about 30 days.

Origin check (`http/origin-check.ts`): applies to POST, PUT and DELETE. `Origin` is compared with the request `Host`; a mismatch gives 403 `forbidden_origin`. A missing `Origin` gives 403 `forbidden_origin` in production and is allowed in development and tests.

## Registration and email (decided 2026-12-14; see decisions.md)

- The email of `check-code` and `complete` comes from the stored row, never from the request.
- "Resend code" adds a row for the same `attemptId`: the new code replaces the older one of that attempt only, so a stranger with the same email cannot invalidate it.
- A code works for 15 minutes, once, and refuses everything after 5 wrong entries, counted with one atomic `UPDATE`. Only its HMAC-SHA-256 with `AUTH_SECRET`, over `attemptId:code`, is stored.
- `complete` checks the code **before** hashing the password with Argon2. In one transaction it claims the code, creates the User (or verifies an `Unverified account` and replaces its password hash) and creates the `auth_sessions` row.
- A failed send deletes the new row, so the earlier code of the attempt keeps working.

### Email module (`email/`)

- `send-email.ts`: `type EmailSender = (message: { to, subject, text, html }) => Promise<void>`. Two implementations: the Brevo sender and the log-only sender. `server.ts` chooses by config and passes the sender into the service, so tests use a fake sender and never call the network.
- Brevo sender: `POST https://api.brevo.com/v3/smtp/email` with `AbortSignal.timeout(10 s)`. Any network error, timeout or non-2xx status becomes `email_send_failed`. Nothing is retried automatically (the User has "Resend code").
- `templates.ts`: pure function `registrationCodeEmail(language, code)` returning subject, text and HTML for `uk` and `en`.
- Log-only sender (not `production` and no `BREVO_API_KEY`): writes `to`, subject and the text with the code to the console log. In production the server does not start without the Brevo variables, and `createEmailSender` throws instead of using the log-only sender.
- Logging: the failure kind and the HTTP status of Brevo, never the API key, the code or the message body (unexpected errors go through `logError`, see "Logging" in Rules).

### Staying under the Brevo free limit (about 300 emails per day)

**Decided by the owner: option C, count in the database.** The per-email limits (1 per 60 seconds, 5 per hour) do not bound the total: many emails can still add up. So `EMAIL_DAILY_LIMIT` (default 250, below the Brevo limit of about 300) is compared with the number of `registration_codes` rows with `createdAt` in the last 24 hours (one `count` query, uses the `createdAt` index; no new table, because every sent email is a row and failed sends are deleted).

| Option | How | Pros | Cons |
| --- | --- | --- | --- |
| A. No global cap (not chosen) | Only the existing limits. When Brevo refuses (limit reached) the app answers `502 email_send_failed` | Nothing to build | Nobody sees the real reason; the Brevo account may be warned; after the limit nobody can register until the next day, without a clear message |
| B. Counter in memory (not chosen) | `EMAIL_DAILY_LIMIT` counted in the process | Simple | Resets on every deploy, restart or sleep, so the real number can exceed the cap; per-process only |
| C. Count in the database (chosen) | As above | Survives restarts; rolling 24 hours stays under any calendar-day limit of Brevo whatever its reset time; clear message | One extra query per send; the cap can still be passed by a small margin when two requests race (the 50 spare emails cover it) |

When the cap is reached the answer is 503 `email_daily_limit_reached`: the User sees "We cannot send emails right now, please try again later" (translated), no code is stored and no email is sent. Anyone can use up the cap on purpose (a denial of service for new registrations until the window moves); the Human check and the general limit per IP slow it down. The default 250 is a starting value: the real Brevo free limit (about 300) is still to be confirmed by the owner on the Brevo site; if it is lower than 250 the owner changes `EMAIL_DAILY_LIMIT` in the Render dashboard.

### Risks to test after setup

- Deliverability (still to be tested by the owner): the email is sent from Brevo's servers with an `@ukr.net` From address, so SPF and DKIM do not align with `ukr.net`, and Gmail may put the email into spam or reject it. Test with 2 to 3 real mailboxes (Gmail, `ukr.net`, one more) and record the result in decisions.md.

## Database layer (implemented)

- `npm run db:generate -w apps/api` runs `drizzle-kit generate` (no database needed) and writes SQL to `apps/api/drizzle/` (committed). `db/schema.ts` imports nothing from the project.
- Startup under `import.meta.main`: `loadConfig()` -> if `DATABASE_URL` is set: `runMigrations` -> `runSeed`, on failure log and exit with code 1; if not set, log a warning and start without the database (`GET /api/version` still works).
- `npm run db:migrate -w apps/api` applies migrations and `npm run db:seed -w apps/api` runs the seed (both load the root `.env`, need `DATABASE_URL`, are safe to repeat). Migrations: `0000` (initial), `0001` (`retired_at` columns, checks) `0002` (`users.email_verified_at`, `email_verification_tokens`), `0003` and `0004` (`registration_codes`), `0007` (`registration_codes.purpose`).
- `createDb`: pool `max: 5`, `connectionTimeoutMillis: 10000`, `idleTimeoutMillis: 30000`, and `pool.on('error')` that logs instead of crashing.
- `loadConfig()` (Zod) is called first at start: invalid values, `REVIEW_TTL_DAYS <= KNOWLEDGE_TTL_DAYS`, or a missing `DATABASE_URL` with `NODE_ENV=production` stop the start.
- `drizzle.config.ts` is outside `tsconfig` `include` (`src` only), so it is not type-checked.

## Seed rules

Accounts come from `SEED_USER_*` and `SEED_ADMIN_*`; a missing pair is skipped with a logged warning. Seeded accounts get `emailVerifiedAt = now` when created, and an existing seeded account with `emailVerifiedAt` empty gets it set (see data-model.md "Seed"). A Topic or Question missing from `seed.json` gets `retiredAt = now`; when it reappears `retiredAt` is cleared. Nothing is deleted and progress rows are kept. Public queries (Topics, counts, readiness, Sessions) filter `retiredAt is null`.

## Open questions

- **Security headers (`helmet`):** not decided. It is a new dependency, so it needs the owner's separate approval.
- **Email verification, still open:** (1) the real Brevo free daily limit (about 300) and whether the Brevo account needs a review before it can send; (2) the deliverability test on 2 to 3 mailboxes (Gmail, `ukr.net`, another) after the setup; (3) whether the earlier migrations `0000` and `0001` (on `origin/develop`, not on `master`) are applied in the owner's Neon; this does not change the plan, a new migration is used in any case. Decided: the daily cap (option C), the login counter reset (option B), limit values as constants in `config/rate-limits.ts`.

## Deploy checklist (after the first deploy on Render) and open items

Things the code and the unit tests cannot prove. Do each once and record the result in [decisions.md](decisions.md).

1. **Check that `req.ip` is the real client address on Render (`trust proxy` is 1).** The login keys and the general limit of 120 requests per minute depend on it. If Render puts more than one proxy in front, or none that sets `X-Forwarded-For`, all Users share one address: one person could block everybody, or the limits would not separate clients. Check once: log `req.ip` for a request from your own network and compare it with your public address (then remove the log), or send 6 failed `POST /api/auth/login` requests for one email from one network and once from another, and see that only the sixth call of the first network is refused.
2. **Deliverability test** with 2 to 3 real mailboxes (Gmail, `ukr.net`, another). The From address is `@ukr.net`, sent from Brevo's servers (SPF and DKIM do not align). Record where the email lands (inbox, spam, rejected).
3. **Brevo daily limit and API key IP restriction.** Confirm the real free daily limit on the Brevo site (about 300; `EMAIL_DAILY_LIMIT` defaults to 250) and whether the account needs a review before it can send. Brevo can restrict an API key to listed IP addresses; Render free has no fixed outgoing IP, so the restriction must stay off, otherwise Brevo refuses the key (HTTP 401) and every email fails with 502 `email_send_failed`.
4. **Run the Neon integration tests once** on the test branch (`DATABASE_URL_TEST`). The repository tests in `apps/api` (`auth/repository.test.ts`, `auth/registration-code-repository.test.ts`) only check the shape of the SQL with a recording fake; they do not prove behaviour on PostgreSQL (the unique index on `users.email`, the claim `where used_at is null`, the latest-code query, the transaction and rollback in `completeRegistration`). Integration tests are skipped without the variable, so `npm run verify` does not run them.
5. **Production start check:** with the Render variables set the server starts; without `BREVO_API_KEY`, `EMAIL_FROM` or `TURNSTILE_SECRET_KEY` it exits with code 1 (it never falls back to the log-only sender). A `NODE_ENV` other than `development`, `test` or `production` also stops the start.
6. **Still undecided:** `helmet` (see "Open questions").

## To do in Step 6 (code items from the Step 5.5 review)

Done in Step 6.2: items 1, 2, 5 (without exit logic beyond the uncaught error at start), 12. Done with email verification (part 1 and 2): items 6 (the general limiter, the login keys and the email limiters), 8 (cookie name), 9 (once-a-day extension, dummy hash, `auth/password.ts`), 11 (error middleware, JSON 404, malformed JSON). Item 7 is done (`email` at most 254; `topicSlugs` and `count` bounds with `POST /api/sessions`). Item 4 is done. Item 13 (`.env.example`, `render.yaml`) is DONE (applied by the main agent; both files now hold `NODE_ENV` and the email variables). Item 3 is done. The rest are not done yet.

1. DONE (migration `0001`). `db/schema.ts`: add `retiredAt` to `topics` and `questions`; drop `questions_public_has_no_owner_check`; add checks `visibility = 'public'` implies `slug` and `topicId` not null, and `email = lower(email)`.
2. DONE (`planRetirement` in `seed-data.ts`). Seed: set and clear `retiredAt` as described above.
3. Public repositories filter `retiredAt is null` (Topics, counts, readiness, Sessions).
4. Progress and Sessions by question `id`: `PUT /api/progress/:questionId`, Session items with `id`, `slug`, `mode`.
5. DONE. `config/env.ts`: add `PORT`, `NODE_ENV`; require `DATABASE_URL` when `NODE_ENV=production` (exit 1); check `REVIEW_TTL_DAYS > KNOWLEDGE_TTL_DAYS`.
6. `config/rate-limits.ts` with all limit values; general per-IP limit on `/api`; login key `ipKeyGenerator(ip) + email`, after validation, only `invalid_credentials` counted.
7. Zod bounds: `topicSlugs` unique, 1..20, slug at most 100; `count` at most 500; `email` at most 254.
8. Cookie name `__Host-auth` / `auth`.
9. Auth: expiry extended at most once per day; dummy Argon2 hash check for unknown emails; `hashPassword` moves to `auth/password.ts`.
10. `domain/percent.ts` and `readiness.ts`: integer half-up arithmetic, 0 questions gives 0.
11. Error handling: add `too_many_requests` to `http/errors.ts`; unknown `/api` routes give JSON 404 `not_found`; malformed JSON gives 400 `validation_error`.
12. DONE. `db/client.ts`: pool settings (connection timeout, max size) and `pool.on('error')` handler.
13. DONE. `.env.example` and `render.yaml`: see the lines below (kept as a record).

`render.yaml`, under the service `envVars`:

```yaml
      - key: NODE_ENV
        value: production
```

`.env.example` (fake values; add what is missing):

```
NODE_ENV=development
PORT=3001
KNOWLEDGE_TTL_DAYS=14
REVIEW_TTL_DAYS=30
```
