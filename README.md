# TechRemind

A universal trainer for revising and checking your knowledge, with no AI at its core: pick topics, answer questions and see an honest picture of what you still remember.

It is meant for any subject and any goal: a school pupil revising history, a student preparing for a test, an exam or admission, or a developer getting ready for an interview. The first public topics are technical; creating your own topics (private `Collection` decks) is [planned](docs/features/personal-collections-import.md).

**Live app:** https://techremind.onrender.com/ (free hosting plan, so the first load may take a while)

## What it does

- **Public topics** in Ukrainian and English: JavaScript, React, SQL & Databases, HTTP & Web Security.
- **Two training modes:** `Self-Check` (reveal the reference answer and rate yourself) and `Quiz` (shuffled options with an immediate check, for the topics where it is ready).
- **Session size** set with a slider or the `Easy`, `Medium`, `Hard` and `All` presets.
- **Session Result** after every run; skipped questions do not lower the score.
- **Works without an account** as a `Guest`.

With an account (email verified by a link):

- **Readiness** per topic and three suggested weak topics on the Dashboard.
- **Knowledge decay:** a `Known` answer becomes `For Review` after 14 days and `Unknown` after 30.
- **Smart queue:** questions to review come first, then new ones, then known ones.
- **Training history** for the last 30 days.

An `Admin` also sees Analytics: total users and topic popularity.

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router |
| Backend | Node.js, Express 5, TypeScript, Zod |
| Database | Neon PostgreSQL, Drizzle ORM |
| Authentication | Email and password (Argon2id), HTTP-only session cookie |
| Email | Brevo HTTP API |
| Tests | Vitest, React Testing Library, Supertest, Playwright |
| CI and hosting | GitHub Actions, Render |

## About this project

The repository began as a minimal starter skeleton with documentation templates and no product features. The TechRemind code base, architecture and business logic were built from scratch on top of it.

It was developed with [Claude Code](https://claude.com/claude-code) in a plan → implement → verify workflow: requirements and technical decisions are written down first, and the roles and commands that drive the work live in [.claude/](.claude/).

## Run locally

Requires Git, Node.js 22.22.1+ and a PostgreSQL database (the project uses [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # then edit .env
npm run dev            # API on http://localhost:3001, frontend on http://localhost:5173
```

In PowerShell use `Copy-Item .env.example .env`.

Main variables in `.env`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Migrations and the seed run when the server starts |
| `DATABASE_URL_TEST` | Separate database for integration tests; without it they are skipped |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` | Seeded demo user |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Seeded admin |
| `BREVO_API_KEY`, `EMAIL_FROM` | Sending verification emails. Without a key the link is only logged |
| `APP_BASE_URL` | Address used to build the verification link |

All variables and defaults: [docs/architecture/backend.md](docs/architecture/backend.md).

## Checks

```bash
npm run verify             # format check, lint, typecheck, unit tests, build
npm run test:e2e:install   # once: downloads Chromium
npm run test:e2e           # end-to-end tests
```

## Project structure

```
apps/web/    React frontend
apps/api/    Express API, database schema and migrations
e2e/         Playwright tests
data/        seed.json: public topics and questions
docs/        requirements, architecture, glossary, guides
.claude/     Claude Code agents, commands and hooks
```

## Documentation

- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture/README.md) and [decision log](docs/architecture/decisions.md)
- [Glossary](docs/glossary.md)
- [Development guide](docs/development.md)
- [Git workflow](docs/git-workflow.md)
- [Planned features](docs/features/)
