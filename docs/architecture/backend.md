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
    config/rate-limits.ts  all rate-limit values in one place (also the login limits, the email limits and the verification link lifetime)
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
      auth-middleware.ts   reads the login cookie for the other routers (`createOptionalUser`; `requireUser` after it answers a Guest with 401); the auth router reads it itself
    auth/        router.ts, service.ts, repository.ts, password.ts (hashPassword, verify)
                 limiters.ts (login, email and register limiters and their key builders; one place, so the reset on verification uses the same key)
                 verification-service.ts, verification-repository.ts (tokens, daily cap, cleanup; see "Email verification")
                 schemas.ts (Zod bodies), session-cookie.ts (cookie name, options, reading the Cookie header by hand)
    email/       send-email.ts (EmailSender type, Brevo sender, log-only sender), templates.ts (uk and en texts, pure)
    test-support/ in-memory repositories, fake sender and a ready test app for the auth tests; recording-db.ts (Drizzle on a fake pg client that records the SQL, for repository tests) (not in the build)
    topics/      router.ts, service.ts, repository.ts
    sessions/    router.ts, service.ts, repository.ts, schemas.ts (Zod body)
    progress/    router.ts, service.ts, repository.ts, schemas.ts (Zod params and body)
    domain/      decay.ts, queue.ts, percent.ts, readiness.ts, verification-link.ts   pure functions, no DB, no Express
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
- The `argon2`, `express-rate-limit` dependencies come from the authentication decision; `drizzle-orm`, `pg`, `zod` (and dev `drizzle-kit`, `@types/pg`) from the data and validation decisions. Email sending (Brevo) uses plain `fetch` with `AbortSignal.timeout`: **no new dependency**.

## Environment variables

| Name | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | Neon connection string | none; required when `NODE_ENV=production`, optional in development |
| `DATABASE_URL_TEST` | Neon test branch, integration tests only | tests skipped when unset |
| `KNOWLEDGE_TTL_DAYS` | `Known` -> `For Review` | `14` |
| `REVIEW_TTL_DAYS` | `Known` / `For Review` -> `Unknown` | `30` |
| `AUTH_SECRET` | not used yet | none |
| `PORT`, `API_PORT` | port | `3001` |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` | seeded test user (role `user`) | none; if not set the account is skipped and a warning is logged |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | seeded admin (role `admin`) | none; if not set the account is skipped and a warning is logged |
| `NODE_ENV` | Strict enum `development`, `test` or `production`: any other value (for example `prod`, `Production`) is a validation error and the server does not start, so a typo cannot silently switch the production rules off. An empty value counts as not set. `production` turns on the `__Host-auth` cookie, the strict Origin check and makes `DATABASE_URL`, `BREVO_API_KEY`, `EMAIL_FROM` and `APP_BASE_URL` required (the server exits without them). Set explicitly in `render.yaml` | `development` |
| `BREVO_API_KEY` | Brevo API key (secret). In development, when not set, emails are not sent: the link is written to the log | none; required when `NODE_ENV=production` |
| `EMAIL_FROM` | Sender address of the emails (the mailbox verified in Brevo) | none; required when `NODE_ENV=production`; in development the log-only sender ignores it |
| `EMAIL_FROM_NAME` | Sender display name | `TechRemind` |
| `APP_BASE_URL` | Public address used to build the `Verification link`, for example `https://techremind.example.onrender.com`. No trailing slash. Never taken from the request `Host` header (a forged header would poison the links) | `http://localhost:5173` in development; required when `NODE_ENV=production`, and then it must start with `https://` |
| `EMAIL_DAILY_LIMIT` | Maximum emails with a `Verification link` in any 24 hours, below the Brevo free limit (about 300 per day; the real number is not yet confirmed). The **only** environment variable for limits: all other limit values are constants | `250` |

`.env.example` lists every variable with fake values (example: `BREVO_API_KEY=xkeysib-fake-key-for-example`, `EMAIL_FROM=sender@example.com`, `APP_BASE_URL=http://localhost:5173`). Secrets only from environment variables, never in code or logs.

The `dev` and `start` scripts of `apps/api` run Node with `--env-file-if-exists=../../.env` (npm runs workspace scripts with cwd `apps/api`, also when started from the root). The root `.env` is loaded when it exists; when it does not (Render), the app starts with the real environment variables. Variables already set in the environment win over `.env`. Vitest does not use this flag, so tests are not affected.

## API endpoints

Keep this section up to date. Status: `GET /api/version`, the `/api/auth/*` endpoints (register, verify-email, resend-verification, login, logout, me), `GET /api/topics`, `POST /api/sessions`, `PUT /api/progress/:questionId` the `/api/training-sessions` endpoints and `GET /api/admin/stats` are implemented; `GET /api/topics` adds `reviewedCount` and `readinessPercent` for a logged-in User. Bodies are JSON. "Auth" = needs a logged-in User. Both languages are returned as `{ uk, en }`.

| Method | Path | Auth | Description | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/version` | no | API name and version (health check) | `200 { "name": "api", "version": "0.1.0" }` | |
| POST | `/api/auth/register` | no | Body `{ email, password, language }` (`language` is `'uk'` or `'en'`: the interface language, used for the email text). **Does not log in and sets no cookie.** New email: creates an `Unverified account` and sends the email. Existing `Unverified account`: replaces the password hash and sends a new email (the older link stops working). Both give the same response. Existing verified email: error, nothing changes. Details in "Email verification" | `201 { status: 'verification_email_sent' }` | 400 `validation_error`, 409 `email_taken` (verified account only), 429 `too_many_attempts`, 502 `email_send_failed` (the account or the new password is already saved; the User can use Resend), 503 `email_daily_limit_reached` (nothing was changed) |
| POST | `/api/auth/login` | no | Body `{ email, password }`. Unknown email: the password is still verified against a dummy Argon2 hash (same response time). Wrong password (also for an `Unverified account`): the same generic error. Correct password but `emailVerifiedAt` empty: refused | `200 { user }` | 400, 401 `invalid_credentials`, 403 `email_not_verified` (counts as a failed attempt), 429 `too_many_attempts` |
| POST | `/api/auth/verify-email` | no | Body `{ token }` (the token from the link, string, at most 200 characters). If the link is valid (see data-model: not used, not expired, latest): marks the link used, sets `users.emailVerifiedAt` (keeps an existing value), creates a new `auth_sessions` row and sets the auth cookie, all in one transaction. This is a POST, not a GET, so mail scanners that open links do not use up the token | `200 { user: { email, role } }` + cookie | 400 `validation_error` (missing or too long token), 400 `invalid_or_expired_link` (expired, used, replaced by a newer email, unknown or changed token: one code for all, nothing changes) |
| POST | `/api/auth/resend-verification` | no | Body `{ email, language }`. Account exists and is unverified: new token, new email, older links stop working. Unknown email or verified account: nothing is sent and the **same** response is returned | `204` (same for all three cases) | 400 `validation_error`, 429 `too_many_attempts` (60 seconds, 5 per hour per email and per IP), 502 `email_send_failed`, 503 `email_daily_limit_reached` |
| POST | `/api/auth/logout` | no | Deletes the `auth_sessions` row, clears the cookie | `204` | |
| GET | `/api/auth/me` | optional | Current User | `200 { user: { email, role } }` or `200 { user: null }` for a Guest | |
| GET | `/api/topics` | optional | All Topics. Guest: `slug, name, description, quizEnabled, questionCount`. User: also `reviewedCount, readinessPercent` | `200 { topics: [...] }` | |
| POST | `/api/sessions` | optional | Body `{ mode: 'self_check' \| 'quiz', topicSlugs: string[], count: number }`. Bounds (Zod): `topicSlugs` unique, 1 to 20 items, each at most 100 characters; `count` integer within `1..available`, at most 500. Builds the queue (User: priority order; Guest: random). Stores nothing. Retired Topics and Questions are ignored. Later it will also accept a collection reference | `200 { questions: [...] }` (each item has its own `mode`) | 400 `validation_error` (empty or duplicate Topics, `count` outside `1..available`), 400 `quiz_not_enabled`, 404 `not_found` (unknown Topic), 429 `too_many_requests` |
| PUT | `/api/progress/:questionId` | yes | `:questionId` is the question `id` (uuid) of a public, not retired Question. Body `{ status: 'known' \| 'unknown' \| 'for_review' }`; sets the status and its date to now (idempotent upsert) | `200 { questionId, status, statusUpdatedAt }` | 400 (also a non-uuid id), 401 `unauthorized`, 404 `not_found` |

Any other `/api` path: JSON 404 `not_found`. A malformed JSON body: 400 `validation_error`. A JSON body over the `express.json()` limit (100 kB): 413 `payload_too_large`. `email` is at most 254 characters.

Error codes added by email verification (the full list is in the "Error format" decision): `email_not_verified` (403), `invalid_or_expired_link` (400), `email_send_failed` (502), `email_daily_limit_reached` (503, the daily cap). `payload_too_large` (413, a body over the size limit, any endpoint) was added later. `too_many_attempts` (429) is reused for the login limits and the email limits. `fields` is used only for `validation_error`. The client translates every code.

Known small information leaks, accepted: `POST /api/auth/register` answers `409 email_taken` for a verified email (the requirements ask for it, but every register request counts in the email limits, so listing emails is slow); `resend-verification` answers `503` for every address (the daily cap is checked first) and `502` only for an existing unverified account (an unknown or verified email is never sent to, so it never fails), and answers faster for an unknown email than for an existing one (no call to Brevo). Both only matter while the provider fails or the cap is reached, or for someone measuring times; the app holds no personal data beyond an email and training progress.

Question item in a Session: `{ id, slug, topicSlug, mode, prompt, answer, explanation | null, status, options? }`. `id` (uuid) is the key for progress; `slug` is an extra field for public questions (null for questions without one). `status` is the current (decayed) status, `'new'` when there is no record (Guest: always `'new'`). `options` (Quiz only) is `[{ text, isCorrect }]`, shuffled for this Session. For a Question the server picks no language; the client does.

Admin statistics (`src/admin/`): `GET /api/admin/stats` answers `200 { totalUsers, topics: [{ slug, name, userCount }] }` to an Admin, 401 `unauthorized` to a Guest and 403 `forbidden` to a User.

Training history (`src/history/`, Users only, 401 `unauthorized` otherwise). Rows older than 30 days are deleted on the next save or read:

| Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/training-sessions` | `{ mode, topicSlugs, knownCount, unknownCount, forReviewCount, skippedCount }` of a finished Session | 204 | 400, 404 `not_found` (unknown Topic) |
| GET | `/api/training-sessions` | | `200 { sessions }`, newest first, each with `id`, `mode`, `topics: [{ slug, name }]`, the four counts, `finishedAt` | |
| DELETE | `/api/training-sessions` | | 204, the whole history of the User | |
| DELETE | `/api/training-sessions/:id` | | 204 | 400, 404 `not_found` (also another User's row) |

`PUT /api/progress/...` is the only write used during training; Guests never call it.

Rate limits (`express-rate-limit`, in memory; all values in one file `config/rate-limits.ts`):

| Limit | Key | Value | Over the limit |
| --- | --- | --- | --- |
| General, all of `/api` | IP | 120 requests per minute | 429 `too_many_requests` |
| `POST /api/sessions` | IP | 60 requests per minute | 429 `too_many_requests` |
| `POST /api/auth/login`, limiter `loginFailed` | IP + trimmed lowercase email | 5 failed attempts per 15 minutes. A failed attempt is `401 invalid_credentials` **or** `403 email_not_verified` | 429 `too_many_attempts` |
| `POST /api/auth/login`, limiter `loginNotVerified` | IP + trimmed lowercase email (same key) | 3 `403 email_not_verified` refusals per 15 minutes | 429 `too_many_attempts` |
| `POST /api/auth/register` and `POST /api/auth/resend-verification`, limiter `emailPerEmailCooldown` | trimmed lowercase email | 1 request per 60 seconds | 429 `too_many_attempts` |
| same two endpoints, limiter `emailPerEmailHour` | trimmed lowercase email | 5 per hour | 429 `too_many_attempts` |
| same two endpoints, limiter `emailPerIpHour` | IP (`ipKeyGenerator`) | 5 per hour | 429 `too_many_attempts` |

The old limit "register: 10 per hour per IP" is **removed**: the new per-IP limit of 5 per hour for both email endpoints is stricter and covers registration (see the "Email verification" decision).

How the limiters work:

- All of them are `express-rate-limit` v8 (`limit`, `windowMs`), in memory, like the others. Values are constants in `config/rate-limits.ts` (names above), built by factory functions that take the values as arguments, so tests can use small numbers. Only `EMAIL_DAILY_LIMIT` comes from the environment (decided by the owner). The limit values are fixed constants, not environment variables (unlike the decay periods); only the daily cap is configurable.
- The login key and the email key are built **after** body parsing and Zod validation (invalid requests do not count). The IP part uses `ipKeyGenerator`. The key builders live in `auth/limiters.ts` and are the only place that knows the key format.
- `loginFailed` and `loginNotVerified` both run before the handler and refuse with 429 even if the password is correct. They count by the response of the handler: the handler stores the failure kind in `res.locals`, and each limiter uses `skipSuccessfulRequests` with its own `requestWasSuccessful` (`loginFailed` counts 401 `invalid_credentials` and 403 `email_not_verified`; `loginNotVerified` counts only 403 `email_not_verified`). Refusals made by a limiter (429) and successful logins are not counted. The boundaries from the requirements must be tested: 5 failures then refused; 3 `email_not_verified` then refused; 3 wrong passwords + 2 `email_not_verified` then refused; 2 `email_not_verified` then a correct password still gives `email_not_verified`.
- The three email limiters are **shared instances** used by both endpoints, so a registration, a second registration and a Resend add up. They count every request that passed validation and reached them, including requests for an unknown or verified email where nothing is sent, **except** a request that ends with 502 `email_send_failed` or 503 `email_daily_limit_reached` (owner decision, 2026-11-29): no email was sent, so it is not counted and the User can press "Resend email" at once after a failed send. The limiters read the status of the response after it is sent (`emailNotSent` in `auth/limiters.ts`), so the handlers need no mark; the login limiters are unchanged. A 409 and every other outcome stay counted, and a request refused by a limiter (429) stays uncounted. Counting everything else is required: if only real sends were counted, the "too many attempts" answer would show that an email has an unverified account. The requirements say the same: the email limits count requests, the cap is configurable, the limit values are fixed.
- Windows of `express-rate-limit` are fixed windows starting at the first request, not sliding: at a window boundary up to twice the limit can pass. Accepted, same as the login limit.
- Counters live in memory and reset on restart or deploy (accepted for the MVP, as before). That is why the daily cap below is counted in the database.
- Reset on verification (**decided by the owner: option B**). The login key contains the IP address, and the verification request comes from the User's current IP, which can differ from the IP of the refused logins; the default memory store can only reset an exact key (`resetKey`), not "all keys of an email". So after a successful verification the service resets `loginFailed` and `loginNotVerified` for the key (IP of the verification request + email): 2 lines, works in the common case (same network). Counters of other IPs for the same email expire within 15 minutes. The requirements word it as "cleared for the same email and IP address". Not chosen: no reset (a rare wait of up to 15 minutes), own store that deletes by email (extra code for a rare case).
- Brevo daily limit protection (decided: option C, count in the database), see "Email verification" below.

Auth sessions: `expiresAt` is extended at most once per day; login and `verify-email` always issue a new token (register no longer does). An `auth_sessions` row is created only for an account with `emailVerifiedAt` set.

Cookie: name `__Host-auth` in production (`NODE_ENV=production`) and `auth` otherwise; HTTP-only, `SameSite=Lax`, `Path=/`, `Secure` in production, about 30 days.

Origin check (`http/origin-check.ts`): applies to POST, PUT and DELETE. `Origin` is compared with the request `Host`; a mismatch gives 403 `forbidden_origin`. A missing `Origin` gives 403 `forbidden_origin` in production and is allowed in development and tests.

## Registration with a `Verification code` (decided 2026-12-14, not implemented yet)

Replaces register, verify-email and resend-verification. The section "Email verification" below and the three routes in "API endpoints" describe the current code until the new routes are built.

| Method and path | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register/request-code` | `{ email, language, attemptId? }` | `200 { attemptId }` | 400 `validation_error`, 409 `email_taken`, 429 `too_many_attempts`, 502 `email_send_failed`, 503 `email_daily_limit_reached` |
| `POST /api/auth/register/check-code` | `{ attemptId, code }` | `204` (the code is not used up) | 400 `validation_error`, 400 `invalid_or_expired_code` |
| `POST /api/auth/register/complete` | `{ attemptId, code, password }` | `201 { user }` and the session cookie | 400 `validation_error`, 400 `invalid_or_expired_code`, 409 `email_taken` |

- `request-code` with a known `attemptId` of the same email is "Resend code": the new code replaces the older one of that attempt only. Any other `attemptId` starts a new attempt.
- The email of `check-code` and `complete` comes from the stored row, never from the request.
- Wrong entries are counted with one atomic `UPDATE`, in both routes.
- `complete` checks the code **before** hashing the password with Argon2. In one transaction it claims the code, creates the User (or verifies an `Unverified account` and replaces its password hash) and creates the `auth_sessions` row. Then it clears `loginFailed` for that IP and email.
- A failed send deletes the new row. The daily cap counts the rows of the last 24 hours. The three email limiters stay on `request-code`.
- Removed with the old routes: `email_not_verified`, `loginNotVerified`, `domain/verification-link.ts`, `APP_BASE_URL` use in emails. Login of an `Unverified account` answers 401 `invalid_credentials`.
- New: `auth/registration-service.ts`, `auth/registration-code-repository.ts`, `domain/verification-code.ts`, `registrationCodeEmail(language, code)`, the lifetime and attempt values in `config/rate-limits.ts`.

## Email verification (implemented in the backend, decided 2026-11-29; see decisions.md)

### Flow

Register (`email`, `password`, `language`), after validation, the Origin check and the three email limiters:

1. If `EMAIL_DAILY_LIMIT` is reached (rows of `email_verification_tokens` with `createdAt` in the last 24 hours): 503 `email_daily_limit_reached`, nothing changes.
2. Find the User by email. Verified: 409 `email_taken`, nothing changes. Not found: insert an `Unverified account` (`passwordHash`, `emailVerifiedAt` null; a unique-violation race is handled by re-reading). Unverified: replace `passwordHash`.
3. Create the token (32 random bytes, base64url), insert the row with the SHA-256 hash, `expiresAt = createdAt + 24 h`.
4. Send the email. On failure delete the new row (so the previous link, if any, still works and the row does not count as a sent email), log the error, answer 502 `email_send_failed`. The account or the new password stays saved, the User uses Resend.
5. Answer `201 { status: 'verification_email_sent' }`. No cookie.

Resend (`email`, `language`): same limiters and cap; an unknown or verified email: stop and answer `204` (nothing sent, nothing written). Unverified: steps 3 to 4, answer `204`.

Verify (`token`): hash the token, read the row (`usedAt`, `expiresAt`, is-latest flag), `isVerificationLinkValid` in `domain/`; invalid: 400 `invalid_or_expired_link`. Valid: in one transaction claim the row (`update ... set used_at = now where id = $1 and used_at is null`; zero rows updated means another request won, answer the same 400), set `users.emailVerifiedAt = coalesce(emailVerifiedAt, now)`, create the `auth_sessions` row. Then set the cookie, reset the login counters (option B above, for the IP and email of this request) and answer `200 { user }`.

Login with the correct password for an unverified account: 403 `email_not_verified`, no cookie, counted by both login limiters. With a wrong password: 401 `invalid_credentials` as for any account. Only the correct password reveals that the account exists and is unverified.

### Email module (`email/`)

- `send-email.ts`: `type EmailSender = (message: { to, subject, text, html }) => Promise<void>`. Two implementations: the Brevo sender and the log-only sender. `server.ts` (or a factory in `auth/`) chooses by config and passes the sender into the service, so tests use a fake sender and never call the network.
- Brevo sender: `POST https://api.brevo.com/v3/smtp/email`, headers `api-key`, `content-type: application/json`, `accept: application/json`; body `sender { name, email }`, `to [{ email }]`, `subject`, `htmlContent`, `textContent`; `AbortSignal.timeout(10 s)`. Any network error, timeout or non-2xx status becomes `email_send_failed`. This is written from knowledge of the Brevo API; the backend role must check it against the current Brevo documentation. Nothing is retried automatically (the User has Resend).
- Logging: log the failure kind and the HTTP status of Brevo, never the API key, the token, the link or the message body (fixed strings; unexpected errors go through `logError`, see "Logging" in Rules).
- `templates.ts`: pure function `verificationEmail(language, link)` returning subject, text and HTML for `uk` and `en`. The text says the link works for 24 hours and once, that the newest email wins, and "check the Spam folder". The language is the `language` field of the request (the interface language when the email was requested), validated by Zod as `'uk' | 'en'`; the field is required.
- Log-only sender (used when `NODE_ENV` is not `production` and `BREVO_API_KEY` is not set): writes `to`, subject and the **link** to the console log, sends nothing. In production the Brevo variables are required and the server exits with code 1 if they are missing (same rule as `DATABASE_URL`). In addition `createEmailSender({ isProduction, ... })` throws in production without the key or the sender address, so production can never fall back to the log-only sender (it would write the links to the log), even if `config/env.ts` is changed. If `BREVO_API_KEY` is set in development, the real sender is used.
- Link format: `${APP_BASE_URL}/verify-email?token=<token>`, a route of the SPA (`react-router`); the Express SPA fallback already serves `index.html` for it. The page reads the token and calls `POST /api/auth/verify-email`. The token is in the query string, so the page removes it from the address bar right after reading it (see frontend.md).

### Staying under the Brevo free limit (about 300 emails per day)

**Decided by the owner: option C, count in the database.** The per-email and per-IP limits (5 per hour each) do not bound the total: many IP addresses and many emails can still add up. So `EMAIL_DAILY_LIMIT` (default 250, below the Brevo limit of about 300) is compared with the number of `email_verification_tokens` rows with `createdAt` in the last 24 hours (one `count` query, uses the `createdAt` index; no new table, because every sent email is a row and failed sends are deleted).

| Option | How | Pros | Cons |
| --- | --- | --- | --- |
| A. No global cap (not chosen) | Only the existing limits. When Brevo refuses (limit reached) the app answers `502 email_send_failed` | Nothing to build | Nobody sees the real reason; the Brevo account may be warned; after the limit nobody can register until the next day, without a clear message |
| B. Counter in memory (not chosen) | `EMAIL_DAILY_LIMIT` counted in the process | Simple | Resets on every deploy, restart or sleep, so the real number can exceed the cap; per-process only |
| C. Count in the database (chosen) | As above | Survives restarts; rolling 24 hours stays under any calendar-day limit of Brevo whatever its reset time; clear message | One extra query per send; the cap can still be passed by a small margin when two requests race (the 50 spare emails cover it) |

When the cap is reached the answer is 503 `email_daily_limit_reached`: the User sees "We cannot send emails right now, please try again later" (translated), nothing is saved, and no email is sent. Anyone can use up the cap on purpose (a denial of service for new registrations until the window moves); the per-IP limit makes this expensive. The default 250 is a starting value: the real Brevo free limit (about 300) is still to be confirmed by the owner on the Brevo site; if it is lower than 250 the owner changes `EMAIL_DAILY_LIMIT` in the Render dashboard.

### Risks to test after setup

- Deliverability (still to be tested by the owner): the email is sent from Brevo's servers with an `@ukr.net` From address, so SPF and DKIM do not align with `ukr.net`, and Gmail may put the email into spam or reject it (also if `ukr.net` publishes a strict DMARC policy). Brevo has accepted the sender `tech-remind@ukr.net`, but it may still review a new account before it can send. Test with 2 to 3 real mailboxes (Gmail, `ukr.net`, one more) after the setup, and record the result in decisions.md.
- Pre-hijacking (accepted, from the requirements): someone can register another person's email with their own password; if that person clicks the link they are logged in to an account whose password the other person knows. The app stores no personal data beyond email and progress, and password reset is out of scope.

## Database layer (implemented)

- `npm run db:generate -w apps/api` runs `drizzle-kit generate` (no database needed) and writes SQL to `apps/api/drizzle/` (committed). `db/schema.ts` imports nothing from the project.
- Startup under `import.meta.main`: `loadConfig()` -> if `DATABASE_URL` is set: `runMigrations` -> `runSeed`, on failure log and exit with code 1; if not set, log a warning and start without the database (`GET /api/version` still works).
- `npm run db:migrate -w apps/api` applies migrations and `npm run db:seed -w apps/api` runs the seed (both load the root `.env`, need `DATABASE_URL`, are safe to repeat). Migrations: `0000` (initial), `0001` (`retired_at` columns, checks) and `0002` (`users.email_verified_at`, `email_verification_tokens`).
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

1. **Check that `req.ip` is the real client address on Render (`trust proxy` is 1).** The per-IP limits (`emailPerIpHour`, the login keys) and the general limit of 120 requests per minute depend on it. If Render puts more than one proxy in front, or none that sets `X-Forwarded-For`, all Users share one address: one person could block everybody, or the limits would not separate clients. Check once: log `req.ip` for a request from your own network and compare it with your public address (then remove the log), or call `POST /api/auth/resend-verification` six times from one network and once from another, and see that only the sixth call of the first network is refused.
2. **Deliverability test** with 2 to 3 real mailboxes (Gmail, `ukr.net`, another). The From address is `@ukr.net`, sent from Brevo's servers (SPF and DKIM do not align). Record where the email lands (inbox, spam, rejected).
3. **Brevo daily limit and API key IP restriction.** Confirm the real free daily limit on the Brevo site (about 300; `EMAIL_DAILY_LIMIT` defaults to 250) and whether the account needs a review before it can send. Brevo can restrict an API key to listed IP addresses; Render free has no fixed outgoing IP, so the restriction must stay off, otherwise Brevo refuses the key (HTTP 401) and every email fails with 502 `email_send_failed`.
4. **Run the Neon integration tests once** on the test branch (`DATABASE_URL_TEST`). The repository tests in `apps/api` (`auth/repository.test.ts`, `auth/verification-repository.test.ts`) only check the shape of the SQL with a recording fake; they do not prove behaviour on PostgreSQL (the unique index on `users.email`, the claim `where used_at is null`, the latest-link query, the transaction and rollback in `verifyEmailAndStartSession`). Integration tests are skipped without the variable, so `npm run verify` does not run them.
5. **Production start check:** with the Render variables set the server starts; without `BREVO_API_KEY` or `EMAIL_FROM` it exits with code 1 (it never falls back to the log-only sender). A `NODE_ENV` other than `development`, `test` or `production` also stops the start.
6. **Still undecided:** `helmet` (see "Open questions").

## To do in Step 6 (code items from the Step 5.5 review)

Done in Step 6.2: items 1, 2, 5 (without exit logic beyond the uncaught error at start), 12. Done with email verification (part 1 and 2): items 6 (the general limiter, the login keys and the email limiters), 8 (cookie name), 9 (once-a-day extension, dummy hash, `auth/password.ts`), 11 (error middleware, JSON 404, malformed JSON). Item 7 is done (`email` at most 254; `topicSlugs` and `count` bounds with `POST /api/sessions`). Item 4 is done. Item 13 (`.env.example`, `render.yaml`) is DONE (applied by the main agent; both files now hold `NODE_ENV` and the email variables). Item 3 is done. The rest are not done yet.

1. DONE (migration `0001`). `db/schema.ts`: add `retiredAt` to `topics` and `questions`; drop `questions_public_has_no_owner_check`; add checks `visibility = 'public'` implies `slug` and `topicId` not null, and `email = lower(email)`.
2. DONE (`planRetirement` in `seed-data.ts`). Seed: set and clear `retiredAt` as described above.
3. Public repositories filter `retiredAt is null` (Topics, counts, readiness, Sessions).
4. Progress and Sessions by question `id`: `PUT /api/progress/:questionId`, Session items with `id`, `slug`, `mode`.
5. DONE. `config/env.ts`: add `PORT`, `NODE_ENV`; require `DATABASE_URL` when `NODE_ENV=production` (exit 1); check `REVIEW_TTL_DAYS > KNOWLEDGE_TTL_DAYS`.
6. `config/rate-limits.ts` with all limit values; general per-IP limit on `/api`; login key `ipKeyGenerator(ip) + email`, after validation, only `invalid_credentials` counted (changed on 2026-11-29: `email_not_verified` counts too, plus the second limiter and the email limiters; see "To do: email verification").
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

## To do: email verification (code items for the backend role)

Status (branch `feat/email-verification-api`): DONE (backend, not committed): items 1 to 10. Item 2 (seed: `toSeedUserRow`, `emailsToMarkVerified` in `seed-data.ts`, used by `seed.ts`; the seed was NOT run), item 7 (routers, wiring in `createApp`, start cleanup) and item 10 (Supertest tests per flow with in-memory repositories and a fake sender: `register-router`, `resend-router`, `verify-router`, `login-router`, `session-router`, plus `origin-check`, `rate-limit`, `server`, `session-cookie`). Item 11 (`.env.example`, `render.yaml`) is DONE too (applied by the main agent, outside the backend role's folders). NOT done: item 12 (owner), the integration tests on the Neon test branch (no `DATABASE_URL_TEST` used; the SQL is covered only by the recording-database test of the token repository), the frontend, the deliverability test and the confirmation of the Brevo limit.

Facts about the finished part, for part 2:
- Migration `0002_married_shotgun` (`users.email_verified_at`, table `email_verification_tokens`, two indexes). `0000` and `0001` are unchanged.
- `createVerificationService({ repository, sendEmail, appBaseUrl, dailyLimit })` returns `assertDailyLimitNotReached` (call it FIRST in register and resend, before the account lookup), `sendVerificationEmail({ userId, email, language })` (cleanup, insert, send, delete the row on failure), `findValidToken(token)`, `claimToken(tokenId, executor?)` (pass the transaction as `executor`) and `cleanupOldTokens()`.
- `createLimiters()` (`auth/limiters.ts`) returns the five limiters, `emailLimiters` (the three email limiters in order, shared by register and resend) and `resetLoginCounters(ip, email)`. The login handler must call `markLoginFailure(res, 'invalid_credentials' | 'email_not_verified')` before it answers with that error; limiters read the validated `req.body.email`, so they go AFTER validation. The limiters decrement a request they or a later limiter refused (owner decision: refused requests are not counted) and, for the three email limiters, a request that ended with 502 or 503 (owner decision, 2026-11-29).
- `createEmailSender(config)` (`email/send-email.ts`) picks the Brevo sender when `BREVO_API_KEY` and `EMAIL_FROM` are set, else the log-only sender; when `config.isProduction` is true it throws instead of choosing the log-only sender. `config/env.ts` requires `EMAIL_FROM` whenever `BREVO_API_KEY` is set.
- `http/validate.ts`: `parseInput(schema, data)` throws `AppError('validation_error', ..., fields)`; `http/error-middleware.ts` exports `apiNotFound` and `errorMiddleware` (both wired in `createApp`).
- The cap counts rows with `createdAt >= now - 24 h` (a row exactly 24 hours old still counts).

1. DONE. New migration (next number after `0001`) generated with `drizzle-kit generate`: `users.emailVerifiedAt` (nullable) and table `email_verification_tokens` with the indexes `(userId, createdAt)` and `createdAt`. Update `db/schema.ts` (keeps importing nothing from the project). Do not edit `0000`/`0001`.
2. DONE. Seed (`seed-data.ts`, `seed.ts`): seeded accounts get `emailVerifiedAt = now` on creation; an existing seeded account with an empty `emailVerifiedAt` gets it set. Unit-test the pure part.
3. DONE. `config/env.ts`: add `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME` (default `TechRemind`), `APP_BASE_URL` (development default `http://localhost:5173`, must be an `https://` URL without trailing slash in production), `EMAIL_DAILY_LIMIT` (default 250, positive integer). With `NODE_ENV=production` the first, second and fourth are required (exit code 1). Update `AppConfig` and `env.test.ts`.
4. DONE. `config/rate-limits.ts`: values for `loginFailed` (5 per 15 minutes), `loginNotVerified` (3 per 15 minutes), `emailPerEmailCooldown` (1 per 60 seconds), `emailPerEmailHour` (5), `emailPerIpHour` (5), `verificationLinkTtlHours` (24); remove the registration limit of 10 per hour. These are constants, not environment variables (the only environment variable for limits is `EMAIL_DAILY_LIMIT`). Factories take the values as arguments.
5. DONE. `domain/verification-link.ts`: `verificationLinkExpiresAt`, `isVerificationLinkValid` (boundaries: valid at 23 h 59 min, invalid at 24 h; used; not latest) with unit tests.
6. DONE. `email/`: `EmailSender` type, Brevo sender (plain `fetch`, timeout, errors become `email_send_failed`), log-only sender, `templates.ts` for `uk` and `en`. Unit-test the templates and the Brevo sender with a stubbed `fetch`; no real calls in tests.
7. DONE. `auth/`: register (no cookie, no login, re-registration replaces the password, same response), `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, login returns 403 `email_not_verified` for an unverified account only after a correct password (dummy-hash behaviour for unknown emails stays), repository functions for tokens (create, delete on failed send, read with is-latest flag, claim, daily count, cleanup of rows older than 2 days on start and on create), cleanup call on server start.
8. DONE. `auth/limiters.ts`: the five limiters, shared instances for the two email endpoints, the keys, the `res.locals` failure marker and `requestWasSuccessful` rules, the reset after verification (option B: `resetKey` of both login limiters for the key IP + email of the verification request).
9. DONE. `http/errors.ts`: add `email_not_verified` (403), `invalid_or_expired_link` (400), `email_send_failed` (502), `email_daily_limit_reached` (503); wire them in the error middleware.
10. DONE. Tests: Supertest for every error code and the limit boundaries listed in "How the limiters work"; link validity (used, expired, replaced, changed, already verified account); register with an existing unverified account; resend for an unknown and a verified email gives the same answer and sends nothing (fake sender not called); failed send deletes the row and keeps the previous link valid; cap reached gives 503 and changes nothing; log-only sender in development; a few integration tests on the test branch for the "latest link" and claim queries. No test-only endpoint is added; an end-to-end test of the link click needs a way to read the link, which is not decided (the Playwright test can cover registration up to the "check your email" screen).
11. DONE (applied by the main agent; the text below is kept as the record of what was needed). `.env.example` (fake values; keep `BREVO_API_KEY=` empty in development so that the log-only sender is used and the link is printed in the console) and `render.yaml`. In `render.yaml`, under `envVars`:

```yaml
      - key: BREVO_API_KEY
        sync: false
      - key: EMAIL_FROM
        value: tech-remind@ukr.net
      - key: EMAIL_FROM_NAME
        value: TechRemind
      - key: APP_BASE_URL
        sync: false
      - key: EMAIL_DAILY_LIMIT
        value: "250"
```

`.env.example` (fake values):

```
BREVO_API_KEY=xkeysib-fake-key-for-example
EMAIL_FROM=sender@example.com
EMAIL_FROM_NAME=TechRemind
APP_BASE_URL=http://localhost:5173
EMAIL_DAILY_LIMIT=250
```

12. Not backend work: the analyst words `docs/requirements.md` the same way (the email limits count requests, the cap is configurable, the limit values are fixed, the counters are cleared "for the same email and IP address"). The owner has registered the Brevo account and the sender `tech-remind@ukr.net` was accepted; still to do for the owner: put the API key into the Render dashboard, confirm the real Brevo daily limit, and run the deliverability test.
