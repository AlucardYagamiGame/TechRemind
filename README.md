# TechRemind

[![CI](https://github.com/AlucardYagamiGame/TechRemind/actions/workflows/ci.yml/badge.svg)](https://github.com/AlucardYagamiGame/TechRemind/actions/workflows/ci.yml)

**A universal trainer for revising and checking knowledge.** Pick topics, practice in two modes and get an honest per-topic picture of what you still remember, because knowledge you do not repeat expires.

**Live demo:** https://techremind.onrender.com/ (free hosting plan)

![TechRemind dashboard](docs/images/dashboard.webp)

## Why TechRemind

Unlike flashcard apps that only track what you have studied, TechRemind tracks what you still remember. Every answer has a timestamp, and a `Known` status decays over time unless it is re-confirmed. Question selection, queue order and readiness scores follow deterministic rules.

It fits any subject and any goal: a pupil revising history, a student preparing for a test, an exam or admission, or a developer getting ready for an interview. It ships with 17 public interview topics (JavaScript, TypeScript, HTML+CSS, Node.js, SQL, HTTP/REST, Git, OOP, Angular, Next.js, Redux, Design Patterns, Algorithms, Databases, Microservices, Networking, C#) with 360 bilingual questions, and every signed-in user can add private topics of their own.

## Features

- **Two training modes.** `Self-Check`: reveal the reference answer and rate yourself `Known`, `Unknown` or `For Review`. `Quiz`: shuffled answer options, an instant check and an explanation after a wrong answer.
- **Session setup.** Choose topics, filter them by `My` and `Public`, then set the volume with a slider or the `Easy`, `Medium`, `Hard` and `All` presets.
- **Shortcuts.** `Warm-up` starts 5 questions at once (your `Unknown` ones first); `Review` starts the questions that are due for review.
- **Session Result.** A score after every run; skipped questions never lower it.
- **Works without an account.** A `Guest` can practice every public topic; signing up saves the progress.
- **Survives a reload.** A running session is kept in `sessionStorage`, so a page reload does not lose it.
- **Bilingual.** The interface and the public questions switch between Ukrainian and English.
- **Responsive dark UI** with loading, error and empty states.

For a registered `User` (email confirmed with a 6-digit code):

- **Readiness per topic** on the Dashboard, for public topics and for My topics.
- **Spaced review.** Statuses decay over time (see below) and the queue puts what you do not know yet or need to repeat ahead of what you already know.
- **My topics.** Private topics of your own (up to 20, with 100 questions each), trained in `Self-Check`:
  - add, edit and delete questions by hand, or select several and delete them together;
  - import a `.md` or `.txt` file or pasted text, with a preview, format errors by line and a check for duplicates before anything is saved;
  - copy a ready prompt (topic and difficulty) to make an import file with any AI chat;
  - fix a broken format with AI (Gemini), used only when the strict parser cannot read the text;
  - generate the missing language of the questions (DeepL).
- **Activity.** Answers per day, the current streak and what is starting to fade in each topic.
- **Training history** of finished sessions, My topics included, kept for 30 days and deletable.
- **Profile** with the email, a profile photo, the language and log out.
- **Password reset** with a code sent by email.
- **Contact** form that emails the message to the team.

An `Admin` also sees **Analytics**: total users and topic popularity.

## How the knowledge model works

| Rule | Behaviour |
| --- | --- |
| `Known` after 14 days | becomes `For Review`, so topic `Readiness` drops |
| `Known` after 30 days | becomes `Unknown` (counted from the same answer) |
| Manual `For Review` after 30 days | becomes `Unknown` |
| Answering again | resets the date and the countdown |
| Queue order | `For Review`, `Unknown` and `New` mixed randomly, then `Known`; no duplicates |
| `Readiness` | `Known / all questions in the topic` |
| `Session Result` | `Known / (questions in the session - Skipped)` |

Both periods are configurable (`KNOWLEDGE_TTL_DAYS`, `REVIEW_TTL_DAYS`). The rules live in pure functions in [apps/api/src/domain](apps/api/src/domain) and are covered by unit tests. The terms are defined in the [glossary](docs/glossary.md).

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, own i18n dictionaries |
| Backend | Node.js, Express 5, TypeScript, Zod |
| Database | Neon PostgreSQL, Drizzle ORM with SQL migrations applied on start |
| Authentication | Email and password, Argon2id, sessions in the database, HTTP-only cookie, Cloudflare Turnstile human check |
| Email | Brevo transactional email over its HTTP API |
| External services | Cloudinary (profile photos, signed upload), Gemini (AI format fix), DeepL (translation); all called with plain `fetch`, no SDKs |
| Testing | Vitest, React Testing Library, Supertest, Playwright |
| Tooling | ESLint, Prettier, Husky, lint-staged, GitHub Actions |
| Hosting | Render, one Node.js service for the API and the built frontend |

## Engineering highlights

- **Layered backend.** Each feature has a router, a service and a repository; business rules are pure functions in `domain/`, and SQL stays in repositories.
- **One error format.** Every failure is JSON `{ error: { code, message, fields? } }`; the UI translates the `code`, so errors are localized.
- **Validation everywhere.** Zod checks request bodies, environment variables and the seed data.
- **Careful authentication.**
  - Argon2id password hashing.
  - A password check against a dummy hash for unknown emails, so response time does not reveal which emails exist.
  - A `__Host-` prefixed HTTP-only cookie in production.
  - An `Origin` check on state-changing requests.
  - Rate limits on login, registration and email sending.
- **Email verification** with a 6-digit code that works for 15 minutes and allows 5 wrong tries; only its HMAC is stored. A Cloudflare Turnstile check runs on every code request, and a global daily cap limits sent emails.
- **Ownership on every query.** Every repository function for private data takes the owner id, so another account's topic or question is always `404`.
- **Cost limits for paid services.** AI fixes and translations have per-account and daily limits, and file and text sizes are capped before anything is sent.
- **Safe logging.** Unexpected errors go through one function that never writes query parameters, hashes, emails or links.
- **One deployable.** In production Express serves the API and the built frontend on one origin, so there is no CORS setup.
- **Free-plan friendly.** Public topics and questions are cached in memory, so guests never wake the database, and the keep-awake ping hits an endpoint that does not touch it.
- **Types shared without a package.** The frontend uses `import type` from the API, and ESLint forbids value imports across apps.

## Testing and quality

- **Unit and component tests** focused on what matters: security, ownership, cost limits, domain rules, one success case per endpoint (Supertest) and the main web flows (React Testing Library).
- **Playwright end-to-end tests** for the Dashboard, the authentication screens and My topics, running against the real backend.
- `npm run verify` runs the format check, lint, typecheck, tests and build; the same command runs in CI on every pull request.
- A pre-commit hook formats and lints staged files.

## How it was built

The project was built specification first. The [requirements](docs/requirements.md) hold user stories and Given/When/Then acceptance criteria, and every technical choice is recorded with its context, decision and rejected alternatives in the [decision log](docs/architecture/decisions.md). Work went in small reviewable steps (at most 500 changed lines each) on short-lived branches, following [GitFlow-style rules](docs/git-workflow.md) with Conventional Commits and squash-merged pull requests. AI assistance came from Claude Code, with its roles and commands kept in [.claude](.claude).

## Run locally

Requires Git, Node.js 22.22.1+ and a PostgreSQL database (the project uses [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev            # API on http://localhost:3001, frontend on http://localhost:5173
```

In PowerShell use `Copy-Item .env.example .env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string; migrations and the seed run on server start |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` | Seeded demo user |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Seeded admin |
| `BREVO_API_KEY`, `EMAIL_FROM` | Registration code emails; without a key the message with the code is only logged in development |
| `APP_BASE_URL` | Public address of the site; required in production |
| `AUTH_SECRET` | Secret for the hashes of registration codes, at least 32 characters; required in production |
| `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile human check; the secret is required in production, the site key is read by the frontend at build time |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_UPLOAD_PRESET` | Profile photos; optional, without them uploads are switched off |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_DAILY_LIMIT` | AI format fix of an import; optional |
| `DEEPL_API_KEY` | Translation of the missing language; optional |

All variables and defaults are described in [docs/architecture/backend.md](docs/architecture/backend.md).

```bash
npm run verify             # format check, lint, typecheck, unit tests, build
npm run test:e2e:install   # once: downloads Chromium
npm run test:e2e           # end-to-end tests
npm run build && npm start # production build on http://localhost:3001
```

## Project structure

```
apps/web/    React frontend
apps/api/    Express API, database schema and migrations
e2e/         Playwright tests
data/        seed.json: public topics and questions (uk, en)
docs/        requirements, architecture, glossary, planned features
.claude/     Claude Code agents, commands and hooks
```

## Roadmap

Not built yet:

**Quality**

- Integration tests against a separate Neon test branch (decided in the [decision log](docs/architecture/decisions.md), not written yet).
- More end-to-end tests: a full training session and registration up to a logged-in User.

**Product** (each one is described in [docs/features](docs/features/))

- [Mixed mode](docs/features/mixed-mode.md): `Self-Check` and `Quiz` in one session.
- [Public question requests](docs/features/public-question-requests.md): users suggest questions, admins review them.
- [Question freshness](docs/features/question-freshness.md): technology version, sources and verified date.
- [PDF and DOCX import](docs/features/import-pdf-docx.md).

## Documentation

- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture/README.md) and [decision log](docs/architecture/decisions.md)
- [Glossary](docs/glossary.md)
- [Development guide](docs/development.md)
