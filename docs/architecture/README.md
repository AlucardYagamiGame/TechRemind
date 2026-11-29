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
| Authentication | Own email + password, Argon2id, sessions in Neon, HTTP-only cookie |
| API | JSON under `/api`; errors `{ error: { code, message, fields? } }`; endpoints in [backend.md](backend.md) |
| Backend | By feature: router -> service -> repository; pure rules in `domain/` |
| Frontend | `react-router`, plain `fetch` in `api.ts`, own i18n dictionaries (uk/en), Tailwind only |
| Shared types | `import type` from `apps/api` in `apps/web`; no shared package |
| Tests | Domain as plain functions, repository mocks in unit tests, a few integration tests on a Neon test branch |
| Hosting | Render free, one Node.js service |

New dependencies approved by the owner: `drizzle-orm`, `drizzle-kit` (dev), `pg`, `@types/pg` (dev), `zod`, `react-router` (plus `argon2`, `express-rate-limit` from the authentication decision).

## Cross-cutting rules

This list only points to where each rule is defined.

- **Errors:** one JSON format `{ error: { code, message, fields? } }` built by one error middleware. See "Error format" in [decisions.md](decisions.md) and "Rules" in [backend.md](backend.md). The UI translates `error.code`.
- **Validation:** Zod for request bodies and params, env variables and `data/seed.json`. See "Validation with Zod" in [decisions.md](decisions.md) and `http/validate.ts` in [backend.md](backend.md).
- **Configuration and env:** read and validated once in `config/env.ts`; variables, defaults and `.env` loading are in "Environment variables" in [backend.md](backend.md). Secrets only from environment variables; `.env.example` is kept up to date (`AGENTS.md`).
- **Reuse:** see "Reuse rules" in [decisions.md](decisions.md) (one function per business rule, SQL only in repositories, UI texts only from dictionaries, glossary terms in code names, a shared component on its second use).

## Still open

Nothing at the moment. The seed rules, the rate limit of `POST /api/sessions`, the cookie and Origin check, and the data model are decided (see [decisions.md](decisions.md)).
