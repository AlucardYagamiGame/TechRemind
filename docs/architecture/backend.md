# Backend (`apps/api`)

Express 5 + TypeScript, PostgreSQL (Neon) through Drizzle ORM and `pg`. Decisions: [decisions.md](decisions.md). Tables: [data-model.md](data-model.md).

## Structure (planned)

```
apps/api/
  drizzle/                 generated SQL migrations (committed)
  drizzle.config.ts
  src/
    server.ts              app, serveFrontend, import.meta.main; wires middleware and routers only
    config/env.ts          reads and validates environment variables (Zod), defaults for the TTLs
    config/rate-limits.ts  all rate-limit values in one place
    db/
      schema.ts            Drizzle tables; imports nothing from the project
      client.ts            pg Pool + drizzle instance
      migrate.ts           applies migrations (runMigrations)
      migrate-cli.ts, seed-cli.ts  entry files of `npm run db:migrate` / `db:seed`
      seed-data.ts         pure part of the seed: Zod validation of data/seed.json, mapping to rows, seed account rules (no database)
      seed.ts              reads data/seed.json, upserts content in one transaction, creates seeded accounts
    http/
      errors.ts            AppError (plain class, no parameter properties) and error codes
      error-middleware.ts  one place that builds the JSON error format
      validate.ts          Zod -> error format helper
      auth-middleware.ts   reads the cookie, sets req.user (optional) / requireUser
      origin-check.ts      Origin check on state-changing requests
    auth/        router.ts, service.ts, repository.ts, password.ts (hashPassword, verify)   (+ rate limiters)
    topics/      router.ts, service.ts, repository.ts
    sessions/    router.ts, service.ts, repository.ts
    progress/    router.ts, service.ts, repository.ts
    domain/      decay.ts, queue.ts, percent.ts, readiness.ts   pure functions, no DB, no Express
```

Tests sit next to the code (`*.test.ts`).

## Rules

- Layers: router (HTTP, validation) -> service (use case, calls domain) -> repository (the only place with SQL/Drizzle). Routers have no SQL and no business rules; repositories have no business rules.
- Business rules live only in `domain/`, one function per rule: `effectiveStatus` (decay), `buildQueue` (priority and no duplicates; random source is a parameter so tests are deterministic), `roundPercent` (half up, integer arithmetic), `readinessPercent` (integer half up; 0 questions gives 0). They get `now` and the TTLs as arguments.
- Decay is applied by services on rows returned by repositories; it is not repeated in SQL.
- All routes are under `/api`. Every input is validated with Zod. Errors use the format in [decisions.md](decisions.md) (`{ error: { code, message, fields? } }`), produced by one error middleware.
- Node.js runs `.ts` files directly: relative imports use the `.ts` extension, only erasable syntax (no `enum`, `namespace`, parameter properties).
- Startup (only under `import.meta.main`): validate env -> apply migrations -> run the seed -> listen. Importing `app` in tests never touches the database or the seed.
- Development: Node.js runs the TypeScript file directly (`node --watch --env-file-if-exists=../../.env`). `npm run build` compiles it to `dist/`.
- Production: `npm start` runs `dist/server.js`. Express also serves the built frontend from `apps/web/dist` (`serveFrontend`); every non-`/api` GET request gets `index.html` (SPA fallback). The port comes from `PORT`, then `API_PORT`, then `3001`.
- `app.set('trust proxy', 1)` on Render. `GET /api/version` must not use the database (health check).
- The `argon2`, `express-rate-limit` dependencies come from the authentication decision; `drizzle-orm`, `pg`, `zod` (and dev `drizzle-kit`, `@types/pg`) from the data and validation decisions.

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
| `NODE_ENV` | `production` turns on the `__Host-auth` cookie, the strict Origin check and makes `DATABASE_URL` required (the server exits without it). Set explicitly in `render.yaml` | none (development) |

`.env.example` lists every variable with fake values.

The `dev` and `start` scripts of `apps/api` run Node with `--env-file-if-exists=../../.env` (npm runs workspace scripts with cwd `apps/api`, also when started from the root). The root `.env` is loaded when it exists; when it does not (Render), the app starts with the real environment variables. Variables already set in the environment win over `.env`. Vitest does not use this flag, so tests are not affected.

## API endpoints

Keep this section up to date. Status: approved, planned for implementation for the endpoints marked (new); `GET /api/version` exists. Bodies are JSON. "Auth" = needs a logged-in User. Both languages are returned as `{ uk, en }`.

| Method | Path | Auth | Description | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/version` | no | API name and version (health check) | `200 { "name": "api", "version": "0.1.0" }` | |
| POST | `/api/auth/register` (new) | no | Body `{ email, password }`; creates the account and logs in (cookie) | `201 { user: { email, role } }` | 400 `validation_error`, 409 `email_taken`, 429 `too_many_attempts` |
| POST | `/api/auth/login` (new) | no | Body `{ email, password }`. Unknown email: the password is still verified against a dummy Argon2 hash (same response time) | `200 { user }` | 400, 401 `invalid_credentials`, 429 `too_many_attempts` |
| POST | `/api/auth/logout` (new) | no | Deletes the `auth_sessions` row, clears the cookie | `204` | |
| GET | `/api/auth/me` (new) | optional | Current User | `200 { user: { email, role } }` or `200 { user: null }` for a Guest | |
| GET | `/api/topics` (new) | optional | All Topics. Guest: `slug, name, description, quizEnabled, questionCount`. User: also `reviewedCount, readinessPercent` | `200 { topics: [...] }` | |
| POST | `/api/sessions` (new) | optional | Body `{ mode: 'self_check' \| 'quiz', topicSlugs: string[], count: number }`. Bounds (Zod): `topicSlugs` unique, 1 to 20 items, each at most 100 characters; `count` integer within `1..available`, at most 500. Builds the queue (User: priority order; Guest: random). Stores nothing. Retired Topics and Questions are ignored. Later it will also accept a collection reference | `200 { questions: [...] }` (each item has its own `mode`) | 400 `validation_error` (empty or duplicate Topics, `count` outside `1..available`), 400 `quiz_not_enabled`, 404 `not_found` (unknown Topic), 429 `too_many_requests` |
| PUT | `/api/progress/:questionId` (new) | yes | `:questionId` is the question `id` (uuid). Body `{ status: 'known' \| 'unknown' \| 'for_review' }`; sets the status and its date to now (idempotent upsert) | `200 { questionId, status, statusUpdatedAt }` | 400 (also a non-uuid id), 401 `unauthorized`, 404 `not_found` |

Any other `/api` path: JSON 404 `not_found`. A malformed JSON body: 400 `validation_error`. `email` is at most 254 characters.

Question item in a Session: `{ id, slug, topicSlug, mode, prompt, answer, explanation | null, status, options? }`. `id` (uuid) is the key for progress; `slug` is an extra field for public questions (null for questions without one). `status` is the current (decayed) status, `'new'` when there is no record (Guest: always `'new'`). `options` (Quiz only) is `[{ text, isCorrect }]`, shuffled for this Session. For a Question the server picks no language; the client does.

`PUT /api/progress/...` is the only write used during training; Guests never call it.

Rate limits (`express-rate-limit`, in memory; all values in one file `config/rate-limits.ts`):

| Limit | Key | Value | Over the limit |
| --- | --- | --- | --- |
| General, all of `/api` | IP | 120 requests per minute | 429 `too_many_requests` |
| `POST /api/sessions` | IP | 60 requests per minute | 429 `too_many_requests` |
| `POST /api/auth/register` | IP | 10 per hour | 429 `too_many_attempts` |
| `POST /api/auth/login` | IP + trimmed lowercase email | 5 failed attempts per 15 minutes | 429 `too_many_attempts` |

The login key is built after body parsing and validation, with the `ipKeyGenerator` helper of `express-rate-limit` v8 for the IP part (IPv6). Only `401 invalid_credentials` counts as a failed attempt; successful logins are skipped.

Auth sessions: `expiresAt` is extended at most once per day; login and register always issue a new token.

Cookie: name `__Host-auth` in production (`NODE_ENV=production`) and `auth` otherwise; HTTP-only, `SameSite=Lax`, `Path=/`, `Secure` in production, about 30 days.

Origin check (`http/origin-check.ts`): applies to POST, PUT and DELETE. `Origin` is compared with the request `Host`; a mismatch gives 403 `forbidden_origin`. A missing `Origin` gives 403 `forbidden_origin` in production and is allowed in development and tests.

## Database layer (implemented)

- `npm run db:generate -w apps/api` runs `drizzle-kit generate` (no database needed) and writes SQL to `apps/api/drizzle/` (committed). `db/schema.ts` imports nothing from the project.
- Startup under `import.meta.main`: `loadConfig()` -> if `DATABASE_URL` is set: `runMigrations` -> `runSeed`, on failure log and exit with code 1; if not set, log a warning and start without the database (`GET /api/version` still works).
- `npm run db:migrate -w apps/api` applies migrations and `npm run db:seed -w apps/api` runs the seed (both load the root `.env`, need `DATABASE_URL`, are safe to repeat). Migrations: `0000` (initial) and `0001` (`retired_at` columns, checks).
- `createDb`: pool `max: 5`, `connectionTimeoutMillis: 10000`, `idleTimeoutMillis: 30000`, and `pool.on('error')` that logs instead of crashing.
- `loadConfig()` (Zod) is called first at start: invalid values, `REVIEW_TTL_DAYS <= KNOWLEDGE_TTL_DAYS`, or a missing `DATABASE_URL` with `NODE_ENV=production` stop the start.
- `drizzle.config.ts` is outside `tsconfig` `include` (`src` only), so it is not type-checked.

## Seed rules

Accounts come from `SEED_USER_*` and `SEED_ADMIN_*`; a missing pair is skipped with a logged warning. A Topic or Question missing from `seed.json` gets `retiredAt = now`; when it reappears `retiredAt` is cleared. Nothing is deleted and progress rows are kept. Public queries (Topics, counts, readiness, Sessions) filter `retiredAt is null`.

## Open questions

- **Security headers (`helmet`):** not decided. It is a new dependency, so it needs the owner's separate approval.

## To do in Step 6 (code items from the Step 5.5 review)

Done in Step 6.2: items 1, 2, 5 (without exit logic beyond the uncaught error at start), 12. The rest is not done yet.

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
13. `.env.example` and `render.yaml`: see the lines below.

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
