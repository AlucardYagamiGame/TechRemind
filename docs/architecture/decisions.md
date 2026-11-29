# Decisions

The decision log. Keep it up to date: AI agents read it before every task.

## How to document a decision

Add a short entry for every significant decision: new endpoints, data model, storage, dependencies, folder structure. Newest first.

```markdown
### YYYY-MM-DD — Short title

- **Context:** What problem or requirement led to this decision?
- **Decision:** What did you choose?
- **Alternatives:** What else did you consider, and why not?
- **Consequences:** What becomes easier or harder?
```

Also keep the "API endpoints" section up to date.

## Decision log

### 2026-11-29 — Step 5.5 review: ids, retired content, production config, limits, cookie name

- **Context:** The review of the Step 5.5 design found gaps. The owner accepted all recommendations (option A in each case). Nothing here is implemented yet; the code items are in the list "To do in Step 6" in [backend.md](backend.md).
- **Decision:**
  1. **Progress and Sessions use the question `id` (uuid).** Session items carry `id` and, for public questions, also `slug` (extra field). The route is `PUT /api/progress/:questionId`; the response is `{ questionId, status, statusUpdatedAt }`. Later (Collections feature) `POST /api/sessions` will also accept a collection reference. `POST /api/sessions` returns `mode` per item (needed by the mixed mode feature), not only at the top.
  2. **A public question may have an owner.** The check `questions_public_has_no_owner_check` is dropped (`docs/features/public-question-requests.md` expects a public question with an author). The migration is not released yet, so the first migration is changed, not a new one added.
  3. **Retired content.** `topics` and `questions` get `retiredAt` (nullable timestamptz). The seed sets it for items that are missing from `seed.json` and clears it when they reappear. Public queries (Topics, `questionCount`, `reviewedCount`, `readinessPercent`, Sessions) filter `retiredAt is null`. Progress rows are kept. This replaces the rule "a removed question stays untouched" from the earlier Seed decision.
  4. **Production needs the database.** With `NODE_ENV=production`, `DATABASE_URL` is required and the server does not start without it (exit code 1). `NODE_ENV=production` is set explicitly in `render.yaml`. Without `DATABASE_URL` in development the server still starts without the database.
  5. **Limits and bounds.** A general per-IP `express-rate-limit` on all of `/api`: 120 requests per minute (429 `too_many_requests`). All rate-limit values live in one file, `config/rate-limits.ts` (general, sessions 60 per minute, login, register). Zod bounds: `topicSlugs` unique, 1 to 20 items (each slug at most 100 characters); `count` an integer within `1..available` and at most 500; `email` at most 254 characters. **Security headers (`helmet`) are NOT decided.** It is a new dependency and needs the owner's separate approval (open question).
  6. **Cookie name:** `__Host-auth` in production and `auth` in development and tests. `session` is not used, to avoid a clash with the glossary term Session. This replaces `__Host-session` / `session` in the "Cookie name and Origin check" decision.
- **Documentation fixes (no owner decision needed):**
  - Login rate-limit key: `ip + trimmed lowercase email`, built after body parsing and validation (the IP part uses the `ipKeyGenerator` helper of `express-rate-limit` v8, so IPv6 is handled). Only `401 invalid_credentials` counts as a failed attempt; successful logins are skipped.
  - The expiry of an `auth_sessions` row is extended at most once per day. Login and register always issue a new token.
  - When the email is unknown, login still verifies the password against a dummy Argon2 hash, so the response time does not reveal which emails exist.
  - The error code `too_many_requests` is added to the error code list (see the Error format decision).
  - `roundPercent` and `readinessPercent` use integer half-up arithmetic (no floating point); a Topic with 0 questions gives 0 and never divides by zero.
  - Unknown `/api` routes return JSON 404 `not_found`; a malformed JSON body returns 400 `validation_error`.
- **Alternatives:** Keeping `slug` in the progress route — private questions have no slug. Keeping the ownership check — blocks the planned public-question requests. Leaving removed questions untouched — they would stay in Sessions and Readiness forever; deleting them would lose progress. Not requiring `DATABASE_URL` in production — a misconfigured deploy would run "healthy" but without accounts. No general limit — only three routes were protected. Adding `helmet` now — new dependency without approval.
- **Consequences:** The seed needs a retire step and the schema one more column on two tables. Every public query must filter `retiredAt is null` (one place per repository). The client sends the question `id` for progress. A deploy without `DATABASE_URL` fails fast.

### 2026-11-29 — Database layer: Drizzle, startup migrations, seed split into pure and DB parts

- **Context:** Implementing the schema, migrations and seed from `data-model.md`.
- **Decision:** `drizzle-orm` + `pg` (dev: `drizzle-kit`, `@types/pg`); `zod` validates `seed.json` and env; `argon2` hashes seed account passwords (Argon2id, 19 MiB, 2 iterations). Database column names are `snake_case`, TypeScript keys `camelCase`. Migrations are generated by `drizzle-kit` into `apps/api/drizzle/` and applied on server start before the seed. The seed is split: `db/seed-data.ts` (pure validation and mapping, unit-tested) and `db/seed.ts` (queries, one transaction). Passwords are hashed before the transaction, and only for accounts that do not exist yet.
- **Alternatives:** One `seed.ts` file — the mapping and validation could not be tested without a database.
- **Consequences:** The server exits with code 1 if migrations or the seed fail. Without `DATABASE_URL` the server starts without the database. The seed does not verify existing accounts' roles or passwords.

### 2026-11-29 — Data model approved

- **Context:** The tables, columns and indexes in [data-model.md](data-model.md) were proposed for owner review.
- **Decision:** The owner approved them as written: `users`, `auth_sessions`, `topics`, `questions`, `quiz_options`, `question_progress`, with the listed keys, checks and indexes.
- **Alternatives:** None recorded; the options were discussed in the earlier decisions (storage, ownership, decay on read).
- **Consequences:** The first Drizzle migration can be generated from this model. Later changes go through new migrations and a new entry here.

### 2026-11-29 — Cookie name and Origin check

- **Context:** The authentication decision requires an HTTP-only cookie and an `Origin` check on state-changing requests, but not the exact names and rules.
- **Decision:**
  - Cookie name: `__Host-auth` in production (so it needs `Secure`, `Path=/` and no `Domain`) and `auth` in development and tests (plain HTTP on localhost). (Renamed from `__Host-session` / `session`; see the Step 5.5 review decision.)
  - The Origin check applies to POST, PUT and DELETE under `/api`. The `Origin` header is compared with the request `Host` (host and port); no extra environment variable. A different `Origin` gives 403 `forbidden_origin`.
  - A missing `Origin`: in production rejected with 403 `forbidden_origin`; in development and tests allowed (so Supertest and tools work).
- **Alternatives:** One cookie name in all environments — `__Host-` cannot be used on plain HTTP. An `ALLOWED_ORIGIN` variable — one more setting that can be wrong. Allowing a missing `Origin` in production — weakens the check.
- **Consequences:** Behind Render's proxy the `Host` seen by Express must be the public one (`trust proxy` is set). Tests must send a matching `Origin` to test the check itself.

### 2026-11-29 — Rate limit for `POST /api/sessions`

- **Context:** Guests can call `POST /api/sessions` without login; it reads the database and returns a queue.
- **Decision:** `express-rate-limit` (already approved) limits `POST /api/sessions` per IP address, for example 60 requests per minute. Over the limit: HTTP 429 `too_many_requests`. Counters are in memory, like the auth limiters.
- **Alternatives:** No limit — a Guest could load the database freely. Limit only Guests — more code, and Users can also be abused. A separate service or Redis store — not needed on one instance.
- **Consequences:** No new dependency. The limit resets on restart or sleep. The value is a starting point and can be changed in code.

### 2026-11-29 — Seed: accounts and removed Questions

- **Context:** The seeding decision left the environment variable names and the case of a Question removed from `seed.json` open.
- **Decision:**
  - Variables: `SEED_USER_EMAIL`, `SEED_USER_PASSWORD`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
  - If a pair is not configured, that account is not created and the server logs a warning; the server still starts.
  - ~~A Question removed from `seed.json` stays in the database untouched.~~ Superseded by the Step 5.5 review decision: items missing from `seed.json` get `retiredAt` and are hidden from public queries; their progress is kept.
- **Alternatives:** Failing the start when the variables are missing — blocks a deploy for an optional test account. Deleting removed Questions — risks losing User progress.
- **Consequences:** The seed variables are listed in `.env.example` and `render.yaml` (`sync: false`).

### 2026-11-29 — Reuse rules

- **Context:** The code is written by several agents; without shared rules the same logic appears twice.
- **Decision:** (1) Every business rule (decay, queue priority, rounding, Readiness) has exactly one function in `apps/api/src/domain/`. (2) No SQL in routers; SQL lives only in repositories. (3) UI texts come only from the dictionaries `uk.ts` / `en.ts`, never inline in components. (4) Glossary terms are used in code names (`reviewedCount`, `readinessPercent`, `sessionScorePercent`, `'for_review'`, `'self_check'`). (5) A new shared component is extracted only when it is needed a second time.
- **Alternatives:** No explicit rules — duplication and drift between agents.
- **Consequences:** The reviewer checks these rules. Percent rounding half up exists once in the API (`domain/`) and once in the web `lib/` (the client computes `sessionScorePercent`); both are tested with the same cases from the requirements (62.5 gives 63).

### 2026-11-29 — Testing strategy

- **Context:** Requirements contain many exact rules (decay days, queue order, rounding) and a database is used.
- **Decision:** Domain functions are tested as plain functions (no mocks). Services are unit-tested with repository mocks. Routers are tested with Supertest and mocked repositories. A few integration tests run against a separate Neon test branch (`DATABASE_URL_TEST`); they are skipped when the variable is not set, so `npm run verify` works without a database. Frontend: React Testing Library with `fetch` mocked by `vi.stubGlobal`. Key flows: Playwright.
- **Alternatives:** Only integration tests — slow and need a database everywhere. Only mocks — would not catch SQL or migration errors. In-memory Postgres (pg-mem) — extra dependency, differs from real Postgres.
- **Consequences:** Fast `verify`; real SQL is covered by a small number of tests. The test branch must be created by the owner in Neon.

### 2026-11-29 — Readiness and Reviewed are calculated on the server, Session Result on the client

- **Context:** Decay is calculated on read, so the same rule must not exist in two places.
- **Decision:** The API returns `reviewedCount`, `readinessPercent` (per Topic) and the current (already decayed) `status` of each question. The client calculates only `sessionScorePercent` from the outcomes of the Session. The repository returns raw progress rows (`status`, `statusUpdatedAt`); the service applies `domain/decay.ts`, so the decay rule is not repeated in SQL. The suggested Topics (3 lowest `readinessPercent`) are chosen on the client, because the tie-break uses the locale collation of the interface language.
- **Alternatives:** Server returns raw statuses and the client computes everything — decay rule duplicated in the browser. Server computes the Session Result too — Sessions are not stored, so it would need the whole list of outcomes sent back.
- **Consequences:** `GET /api/topics` does a per-User scan of progress rows (hundreds of rows, acceptable). A decayed `Known` is still `Reviewed`.

### 2026-11-29 — Frontend structure, UI library and i18n

- **Context:** Several pages, two languages, dark theme with blue accents.
- **Decision:**
  - Routing with `react-router` (new dependency): `/` Dashboard, `/session` Session, `/session/result` Session Result, `/login`, `/register`. The running Session lives in a React Context (not in the URL); opening `/session` or `/session/result` without a Session redirects to `/`.
  - Data: plain `fetch` in a small `src/api.ts`, React state and hooks, controlled forms. No data-fetching library.
  - i18n: own dictionaries `i18n/uk.ts` and `i18n/en.ts` (same keys, typed), a `useI18n` hook and a Context. Language is saved in `localStorage` (errors ignored).
  - No UI library: Tailwind 4 and small own components.
  - Folders: by feature (`features/dashboard`, `session`, `auth`) plus `components/`, `lib/`, `hooks/`. See [frontend.md](frontend.md).
- **Alternatives:** TanStack Query — useful but extra for 4 requests. `i18next` — heavy for two languages. shadcn/Mantine — more code and dependencies than the UI needs. State-based pages without a router — no back button, no URLs for login.
- **Consequences:** One new frontend dependency (`react-router`). The Session is lost on reload; this matches the requirement (no Session Result after a closed tab).

### 2026-11-29 — API design: resources, texts, quiz check

- **Context:** The client needs Topics, a Session queue and a way to save a status.
- **Decision:**
  - `GET /api/topics`, `POST /api/sessions` (builds the queue; stores nothing), `PUT /api/progress/:questionId` (question `id`, uuid; idempotent: sets the status and its date to now). Auth endpoints as in the authentication decision. Full list in [backend.md](backend.md).
  - The API returns both languages (`{ uk, en }`) for names, prompts, answers and explanations; the client picks the language, so switching language needs no new request.
  - In `Quiz` the server sends the options with `isCorrect`, shuffled for each Session; the client checks the choice and shows the explanation. This works without a request for Guests and offline-tolerant for Users.
  - `GET /api/auth/me` returns `200 { user: null }` for a Guest (no 401 noise in the console).
- **Alternatives:** One language per request (`?lang=`) — a new request on every switch. A server-side check endpoint for Quiz — a round trip per answer, and Guests would still need it. Saving through `POST /api/sessions/:id/answers` — needs stored Sessions, which are out of scope.
- **Consequences:** A user can read the correct option in the network tab; accepted, because there is no competitive scoring and the answer is shown right after anyway. Payloads are slightly larger (both languages).

### 2026-11-29 — Error format

- **Context:** The UI must show errors in the interface language, so it needs stable codes.
- **Decision:** Every error response is JSON `{ "error": { "code": string, "message": string, "fields"?: { [fieldName]: string } } }`. `code` is machine-readable (`validation_error`, `invalid_credentials`, `email_taken`, `too_many_attempts`, `too_many_requests`, `unauthorized`, `forbidden_origin`, `not_found`, `quiz_not_enabled`, `internal_error`); `message` is English, for developers and logs; `fields` maps a field name to a code (for example `password: "too_short"`). The UI translates `code` (and field codes) through the dictionary. HTTP statuses: 400 validation, 401 not logged in / bad credentials, 403 wrong Origin, 404 not found, 409 email taken, 429 too many attempts, 500 unexpected (details only in the log). One central Express error middleware produces all of them.
- **Alternatives:** Only a text message — cannot be translated. RFC 9457 problem+json — more fields than needed.
- **Consequences:** Every new error needs a code and two dictionary texts. Stack traces and SQL are never returned.

### 2026-11-29 — Types are shared with `import type`, no shared package

- **Context:** The web app needs the shapes of API responses.
- **Decision:** `apps/web` imports types from `apps/api` with `import type` only (for example the response types and `z.infer` types of the Zod schemas). No runtime import from `apps/api`, no shared workspace package.
- **Alternatives:** A `packages/shared` workspace — extra package and build setup. Duplicated types — drift.
- **Consequences:** Response types are the single source of truth in the API. The web `tsconfig` must be able to resolve `apps/api/src`; ESLint should forbid non-type imports from `apps/api`.

### 2026-11-29 — Validation with Zod

- **Context:** Rules say "validate input"; there are bodies, params and the seed file.
- **Decision:** Zod (new dependency) validates request bodies and params, the environment variables and `data/seed.json`. A small helper turns a `ZodError` into the error format.
- **Alternatives:** Hand-written checks — repetitive and untyped. Valibot / ArkType — smaller or faster, but less known; no need here.
- **Consequences:** Input types are inferred from schemas. An invalid seed stops the server start with a clear message.

### 2026-11-29 — Backend structure by feature

- **Context:** `server.ts` must be split before auth, topics, sessions and progress are added.
- **Decision:** `apps/api/src/` by feature: `auth/`, `topics/`, `sessions/`, `progress/`, each with `router` -> `service` -> `repository`. Shared folders: `db/` (connection, schema, migrations runner, seed), `config/` (env), `http/` (error middleware, validation helper, auth and Origin middleware). Pure rules live in `domain/` as plain functions without database access (decay, queue priority, rounding half up, Readiness). `server.ts` keeps `export const app`, `serveFrontend` and the `import.meta.main` check; it only wires middleware and routers. Details: [backend.md](backend.md).
- **Alternatives:** Layers at the top level (`routes/`, `services/`) — a feature touches many folders. Everything in `server.ts` — unmaintainable.
- **Consequences:** Domain rules are easy to test. Routers contain no SQL and no business rules. The `.ts` extension in relative imports and erasable syntax stay mandatory (so error classes do not use parameter properties).

### 2026-11-29 — Migrations: drizzle-kit, applied on server start

- **Context:** Render free has no shell step between build and start, and the seed runs on every start.
- **Decision:** Migrations are generated with `drizzle-kit generate` into `apps/api/drizzle/` and committed. On server start (only when run directly, not on import) the API applies pending migrations and then runs the seed. Migrations are only added, never edited after release. `drizzle-kit` is a dev dependency; the generated SQL files ship with the app.
- **Alternatives:** `drizzle-kit push` — no history, unsafe for production. Migrating in the Render build command — the build has no guaranteed database access and a failed migration would be hidden in the build log.
- **Consequences:** The first request after a deploy waits for migrations. With one instance there is no concurrent-migration problem; with several it would need a lock. The schema file must not import other project files (the `drizzle-kit` loader does not resolve `.ts` extensions reliably).

### 2026-11-29 — Database access: Drizzle ORM with `pg`

- **Context:** Neon PostgreSQL is decided; code must be typed and strict-mode friendly.
- **Decision:** `drizzle-orm` with the `pg` driver (`drizzle-orm/node-postgres`), a `Pool` created once in `db/`. New dependencies: `drizzle-orm`, `pg`, dev: `drizzle-kit`, `@types/pg`. The Neon connection string (with `sslmode=require`, pooled host) is in `DATABASE_URL`.
- **Alternatives:** `@neondatabase/serverless` — made for serverless/edge; this is a long-running Node service, so plain `pg` over TCP is simpler and works with any Postgres (also a local one). Prisma — heavy client and generation step. Kysely or raw SQL — less help with schema and migrations.
- **Consequences:** The first query after Neon wakes up can be slow, so the pool must have a connection timeout of several seconds and the health check `/api/version` must not touch the database. Typed schema is the source of truth for tables.

### 2026-11-28 — Authentication: own email + password, sessions in Neon

- **Context:** Users need saved progress; requirements ask for simple email + password register, login and logout only. The app is one Express service with one database, deployed on Render free (512 MB RAM, sleeps when idle).
- **Decision:**
  - Own authentication in the Express API: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
  - Passwords are hashed with Argon2id (`argon2` package, OWASP minimum: 19 MiB memory, 2 iterations, parallelism 1).
  - Sessions are stored in Neon: table `auth_sessions` (`id` = SHA-256 hash of the session token, `userId`, `expiresAt`). The browser gets the random token in an HTTP-only cookie (`Secure` in production, `SameSite=Lax`, `Path=/`, about 30 days, extended while the user is active).
  - Users have a role: `user` or `admin`. Roles are checked on the server only.
  - `/api/auth/register` and `/api/auth/login` are rate-limited with `express-rate-limit`. Login: at most 5 failed attempts per 15 minutes for the same email and the same IP address; successful logins are not counted; after the limit, further login attempts for that email and IP are refused until the 15-minute window ends, even with the correct password. Registration: at most 10 requests per hour per IP address. Over the limit the API answers HTTP 429 and the user sees a "too many attempts" message in the interface language. The counters live in the server's memory (the `express-rate-limit` default), so they reset on restart or sleep; this is accepted for the MVP.
  - `AUTH_SECRET` stays in the environment variables but is not used by sessions yet.
- **Alternatives:** JWT in a cookie — logout and role changes do not take effect until the token expires, and refresh tokens add complexity; with one service a stateless token gives no benefit. JWT in `localStorage` — can be stolen through XSS. External auth service (Clerk, Auth0, Supabase Auth) — an extra service and keys for a simple requirement. `scrypt` from `node:crypto` — no dependency, but needs more memory for the same strength on Render free. Hand-written rate limiter — less reliable than a maintained package.
- **Consequences:** Two new dependencies: `argon2`, `express-rate-limit`. One database query per authenticated request. Logout deletes the user's `auth_sessions` row, and "log out everywhere" is possible later. Render needs `app.set('trust proxy', 1)`. Security rules: the same error for a wrong email or password, email trimmed and lowercased with a unique index, password length 8–128, `Origin` check on state-changing requests, the password hash is never returned or logged.

### 2026-11-28 — Question ownership is ready for personal Collections

- **Context:** The planned feature `docs/features/personal-collections-import.md` adds private questions owned by a User. The MVP data model must support it without a rewrite.
- **Decision:** One `questions` table for public and private questions: `visibility` (`public` | `private`), `ownerId` (nullable: empty for seeded public questions; a public question may also have an owner, e.g. a future User-submitted question, so there is no check forbidding it), `topicId` (nullable: personal questions will belong to a Collection instead). In the MVP every question is `public`, has no owner (by seed, not by a database check) and has a topic. `collectionId` is added together with the feature. Progress is stored per `userId` + `questionId`, so it works the same for public and private questions.
- **Alternatives:** A separate table for personal questions — session queue, progress and `Readiness` would need two code paths. Only `ownerId` (empty = public) — simpler, but a future User-submitted public question with an author would not fit.
- **Consequences:** Queries for public content filter by `visibility = 'public'`. `slug` is required only for seeded public questions.

### 2026-11-28 — Decay periods come from environment variables with defaults

- **Context:** Requirements say the decay periods are configurable: `KNOWLEDGE_TTL_DAYS=14`, `REVIEW_TTL_DAYS=30`.
- **Decision:** The API reads `KNOWLEDGE_TTL_DAYS` and `REVIEW_TTL_DAYS` from the environment and falls back to `14` and `30` when they are not set.
- **Alternatives:** Constants in code — simpler, but contradicts the requirement.
- **Consequences:** Nothing has to be set on Render. `.env.example` lists both variables with the default values for documentation.

### 2026-11-27 — PR title and description are generated

- **Context:** PR titles must follow Conventional Commits (they become the commit on `develop` after squash), and an empty PR description is useless for review.
- **Decision:** One GitHub Actions workflow `.github/workflows/pr.yml` (`actions/github-script`, no AI). If the title is invalid it generates one: `chore(release): <date>` for `develop` → `master`, else the first valid commit message, else the branch name. It fills the "Changes" section with the commits and changed files grouped by area, and fails if the final title is still invalid. `release` is an allowed scope, only for `chore(release)`.
- **Alternatives:** Copilot summary — manual and paid; an AI API in the workflow — paid key.
- **Consequences:** Summary, How to test and Checks are still written by hand. When an AI agent opens the PR it fills the whole template (`AGENTS.md`).

### 2026-11-27 — Git workflow: develop / master, squash, rebase

- **Context:** `master` is deployed, so it must only receive checked work.
- **Decision:** Work branches `<type>/<short-name>` from `develop`, PRs into `develop` with Squash and merge, releases `develop` → `master` with a merge commit. Work branches are updated with `git rebase origin/develop` and `git push --force-with-lease`; `develop` and `master` are never rebased. Full rules: `docs/git-workflow.md`.
- **Alternatives:** Only `master` — every merge would deploy unchecked work. Merging `develop` into work branches — noisy history.
- **Consequences:** History on `develop` is linear, one commit per PR. A rebase rewrites the branch, so it needs a force push.

### 2026-11-27 — CI and deploy are configured in the repository

- **Context:** Deploy must start automatically after a merge into `master`, but only if the code works.
- **Decision:** GitHub Actions `ci.yml` runs `npm ci` and `npm run verify` on every PR and on pushes to `develop` and `master`. Render is configured by the Blueprint `render.yaml` (region Frankfurt, branch `master`, health check `/api/version`, `autoDeployTrigger: checksPass`). Secrets use `sync: false` and are entered in the Render dashboard; `AUTH_SECRET` is generated by Render.
- **Alternatives:** Configuring the service by hand in the dashboard — settings are not visible or reviewable in the repo.
- **Consequences:** A red CI on `master` blocks the deploy. Changing a setting = editing `render.yaml` and releasing it.

### 2026-11-27 — Data storage: Neon PostgreSQL

- **Context:** User progress (question statuses and dates) is the core value of the app and must survive restarts and redeploys.
- **Decision:** Managed PostgreSQL on Neon (free plan). One Neon branch for local development, the main branch for the deployed app.
- **Alternatives:** In memory or JSON file — data is lost on restart on free hosting. MongoDB Atlas — the data is relational (users, topics, questions, per-user statuses).
- **Consequences:** Needs `DATABASE_URL` in `.env` and on Render; schema and migrations are decided in Step 5.

### 2026-11-27 — Hosting: Render free web service

- **Context:** A live link makes the portfolio project stronger; the starter runs as one Node.js service.
- **Decision:** One Render free web service (build `npm ci --include=dev && npm run build`, start `npm start`).
- **Alternatives:** Render PostgreSQL — expires after 30 days, so the database stays on Neon.
- **Consequences:** The service sleeps after 15 minutes without traffic; the first request then takes about a minute. No background jobs can be relied on.

### 2026-11-27 — Status decay is calculated on read

- **Context:** `Known` becomes `For Review` after 14 days and `Unknown` after 30 days, both counted from the same `Known` answer. A manually marked `For Review` becomes `Unknown` after 30 days from the mark.
- **Decision:** Store the status and the date it was set; the current status is calculated when it is read: `Known` is `For Review` from day 14 and `Unknown` from day 30 after the date it was set; `For Review` set manually is `Unknown` from day 30 after the date it was set; `Unknown` and `New` never change. The 30 days are not restarted when `Known` becomes `For Review`.
- **Alternatives:** A scheduled job that updates statuses — does not run while the free Render service sleeps.
- **Consequences:** No scheduler; statuses are always correct at the moment they are shown.

### 2026-11-27 — Training sessions are not stored in MVP

- **Context:** Guests have no account; training history for Users is out of scope.
- **Decision:** The API builds the session queue; each User answer immediately updates that question's status; the Session Result is calculated on the client. Guests write nothing to the database.
- **Alternatives:** Storing sessions — needed only for training history, which is out of scope.
- **Consequences:** Adding training history later means adding a new table, without rewriting existing data.

### 2026-11-27 — Seeding

- **Context:** Public content lives in `data/seed.json` and must be updatable over time (new questions, enabling quiz per topic).
- **Decision:** The seed runs on every server start and never creates duplicates: topics are matched by `slug`, questions by their own `slug`. The seed never changes user progress. Two accounts are created on start: a test user (role `user`) and an admin (role `admin`); their emails and passwords come from environment variables, not from `seed.json`. The test user gets the demo progress from `seed.json` once, when the account is created; after that its progress changes like any other User's.
- **Alternatives:** Seeding by hand once — new questions and quiz updates would need a manual step after every deploy.
- **Consequences:** Updating public content = edit `seed.json`, push, redeploy. Editing a question's text keeps its progress because the `slug` does not change. Items removed from `seed.json` are retired, not deleted (Step 5.5 review decision).
