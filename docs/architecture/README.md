# Architecture

This folder records **how** the application is built and **why**. Keep it short and up to date: AI agents read this file and `decisions.md` before every task (they are loaded automatically through `CLAUDE.md`), and so will anyone who reviews your project.

| File | Content |
| --- | --- |
| `README.md` | This overview: parts of the system, how they talk, cross-cutting rules |
| `data-model.md` | Tables, relations, keys |
| `backend.md` | Backend structure and rules, API endpoints |
| `frontend.md` | Frontend structure and rules |
| `decisions.md` | The decision log |

## Provided infrastructure

The starter contains infrastructure only, with no product features.

| Part | Location | Technology |
| --- | --- | --- |
| Frontend | `apps/web` | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Backend | `apps/api` | Node.js, Express 5, TypeScript |
| Unit tests | `apps/*/src/**/*.test.ts(x)` | Vitest, React Testing Library, Supertest |
| End-to-end tests | `e2e/` | Playwright |
| Workspace | root `package.json` | npm workspaces |

Details: [backend.md](backend.md), [frontend.md](frontend.md).

## How the applications communicate

```
Browser ──► Vite dev server (localhost:5173) ──/api/*──► Express (localhost:3001)
```

- The frontend uses relative URLs such as `fetch('/api/version')`.
- In development, the Vite proxy (`apps/web/vite.config.ts`) forwards every `/api/*` request to Express. The browser sees a single origin, so no CORS setup is needed.
- Ports can be changed with the `API_PORT` and `WEB_PORT` environment variables.
- In production there is no Vite: Express serves the frontend and the API from the same origin, so relative `/api` URLs keep working and still no CORS is needed. The whole application deploys as one Node.js web service (build: `npm run build`, start: `npm start`).

## Decided stack (details in [decisions.md](decisions.md))

| Area | Choice |
| --- | --- |
| Database | Neon PostgreSQL, Drizzle ORM + `pg`, drizzle-kit migrations applied on server start, then the seed |
| Validation | Zod (requests, env, seed) |
| Authentication | Own email + password, Argon2id, sessions in Neon, HTTP-only cookie. Email verification by a one-use `Verification link`; the verified User is logged in by the link (see "Email verification" in [decisions.md](decisions.md)) |
| Email | Brevo transactional email over its HTTP API (plain `fetch`, no dependency), sender `tech-remind@ukr.net`; in development without a key the link is only logged. Variables `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `APP_BASE_URL`, `EMAIL_DAILY_LIMIT` ([backend.md](backend.md)) |
| API | JSON under `/api`; errors `{ error: { code, message, fields? } }`; endpoints in [backend.md](backend.md) |
| Backend | By feature: router -> service -> repository; pure rules in `domain/` |
| Frontend | `react-router`, plain `fetch` in `api.ts`, own i18n dictionaries (uk/en), Tailwind only |
| Shared types | `import type` from `apps/api` in `apps/web`; no shared package |
| Tests | Domain as plain functions, repository mocks in unit tests, a few integration tests on a Neon test branch |
| Hosting | Render free, one Node.js service |

New dependencies approved by the owner: `drizzle-orm`, `drizzle-kit` (dev), `pg`, `@types/pg` (dev), `zod`, `react-router` (plus `argon2`, `express-rate-limit` from the authentication decision). Email verification adds **no** dependency.

## Cross-cutting rules

This list only points to where each rule is defined.

- **Errors:** one JSON format `{ error: { code, message, fields? } }` built by one error middleware. See "Error format" in [decisions.md](decisions.md) and "Rules" in [backend.md](backend.md). The UI translates `error.code`.
- **Validation:** Zod for request bodies and params, env variables and `data/seed.json`. See "Validation with Zod" in [decisions.md](decisions.md) and `http/validate.ts` in [backend.md](backend.md).
- **Email:** one `EmailSender` function (Brevo, or log-only in development without a key); templates in `uk` and `en`; the `Verification link` is built only from `APP_BASE_URL`. The production server does not start without the Brevo variables, and `createEmailSender` throws in production instead of using the log-only sender.
- **Logging:** unexpected errors are logged only through `logError` (`http/safe-error-log.ts`): never query parameters, hashes, emails or links. See "Logging" in [backend.md](backend.md). See "Email verification" in [backend.md](backend.md).
- **Configuration and env:** read and validated once in `config/env.ts`; variables, defaults and `.env` loading are in "Environment variables" in [backend.md](backend.md). Secrets only from environment variables; `.env.example` is kept up to date (`AGENTS.md`).
- **Reuse:** see "Reuse rules" in [decisions.md](decisions.md) (one function per business rule, SQL only in repositories, UI texts only from dictionaries, glossary terms in code names, a shared component on its second use).

## Still open

The seed rules, the rate limit of `POST /api/sessions`, the cookie and Origin check, and the data model are decided (see [decisions.md](decisions.md)). Email verification is decided (2026-11-29) and implemented in the backend (the frontend is not done): the daily cap (count in the database, `EMAIL_DAILY_LIMIT`, default 250, 503 `email_daily_limit_reached`), the reset of the login counters after verification (for the IP and email of the verification request) and the limit values as constants in `config/rate-limits.ts`. The owner has registered Brevo and the sender `tech-remind@ukr.net` was accepted. Still open:

1. **Deliverability test** with 2 to 3 real mailboxes (Gmail, `ukr.net`, another) after the setup; the result goes into [decisions.md](decisions.md).
2. **Brevo free daily limit:** the owner confirms the real number (about 300; the default cap is 250) and whether the account needs a review before it can send.
3. **Migrations `0000` and `0001`** (in `origin/develop`, not in `master`): whether they are applied in the owner's Neon. It does not change the plan: email verification uses a NEW migration in any case.
4. `helmet` (security headers) is still not decided.
5. **Not done yet for email verification:** the frontend (`/verify-email`, the "check your email" block, the Resend button) and integration tests on the Neon test branch. The email variables in `.env.example` and `render.yaml` are done.
6. **Deploy checklist** ("Deploy checklist" in [backend.md](backend.md)): check once after the first deploy that `req.ip` is the real client address behind Render's proxy (the per-IP limits depend on it); the deliverability test; the Brevo daily limit and the API key IP restriction; run the Neon integration tests once.
