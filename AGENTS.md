# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project

TechRemind, a universal trainer for revising knowledge and preparing for tests, exams and interviews in any subject, built on a full-stack TypeScript starter. The application to build is described in `docs/requirements.md`; what is already built and why is recorded in `docs/architecture/`.

```
apps/web/   React 19 + Vite + Tailwind CSS 4 frontend (Vitest + React Testing Library)
apps/api/   Express 5 API on Node.js: src/server.ts (createApp) plus folders by feature in src/ (Vitest + Supertest)
e2e/        Playwright end-to-end tests (playwright.config.ts at the root)
docs/       requirements.md (what to build), architecture/ (how it is built, decisions), glossary.md (domain terms),
            development.md (how to run),
            features/ (planned features: do not implement unless asked)
.claude/    Claude Code roles: lead (only on demand, `claude --agent lead`: the main session delegates and
            cannot edit), analyst (docs/, data/), architect (docs/architecture/), backend, frontend,
            reviewer, verifier; commands /plan-feature, /implement, /verify
```

- npm workspaces, one `package.json` at the root. Run commands from the root.
- The browser calls the API with relative `/api/...` URLs. In development Vite (port 5173) proxies them to Express (port 3001). In production (`npm run build && npm start`) Express serves the built frontend and the API on one port.

## Before implementing a feature

1. Read the parts of `docs/requirements.md` that relate to the task. Implement only what it asks for. If it is empty or unclear, ask instead of guessing.
2. Follow the decisions recorded in `docs/architecture/decisions.md`. `requirements.md` and the files in `docs/architecture/` are large: search them first and read only the matching sections (`README.md`, `decisions.md`, and `backend.md`, `data-model.md` or `frontend.md` for the part you change). The `analyst` and `architect` roles may read them in full. Files in `docs/features/` describe planned features: keep the design compatible with them, but do not build them until asked.
3. Read the code you are about to change.
4. For anything larger than a small fix, propose a short plan first (or use `/plan-feature`).

## Reviewable changes

- At most 500 changed lines of code (added plus deleted) per step and per PR. Tests count; docs, lock files and generated migrations do not. If more is needed, propose a split first. Stop after each step.
- Run `git status --short` before a step, so that earlier changes are not reported as yours.
- After a step, report from the real diff, not from memory: one line per changed file (what and why) and the `git diff --numstat` totals, including new files. Paste code or diffs only when asked.

## Conventions

- Use the terms from `docs/glossary.md` exactly — in code, UI texts and tests. Do not mix up terms the glossary marks as different. If a needed term is missing, ask instead of inventing one.
- Before creating or moving a file, follow the folder rules in `docs/architecture/frontend.md` or `backend.md`. Never invent a folder, a layer or a location; if no rule fits, ask. `.claude/hooks/folder-structure.mjs` blocks new folders and new files in the root of `src/`: do not work around it with the shell.
- TypeScript strict mode everywhere. Avoid `any`; type API request and response shapes.
- No comments in code or config files (including tests). Keep only directives a tool needs (`eslint-disable`, `@ts-expect-error`, triple-slash references). Record reasons in `docs/architecture/` instead.
- Prefer simple, readable code over abstractions. Do not add files, layers or features "for later".
- Do not add dependencies unless clearly needed. Explain every new dependency and why it is needed.
- Use the data storage, hosting and other technical decisions recorded in `docs/architecture/decisions.md`. If a decision the task needs is missing, propose options and ask instead of choosing silently.
- Secrets (database URLs, API keys) come from environment variables. Never hard-code them, never commit `.env`, and keep `.env.example` up to date with variable names and fake values.
- Frontend: function components and hooks, Tailwind utility classes, handle loading/error/empty states, accessible semantic HTML.
- Backend: all routes under `/api`, validate input, return JSON errors with correct status codes. Node.js runs the `.ts` files directly, so relative imports use the `.ts` extension and only erasable TypeScript syntax is allowed (no `enum`, `namespace` or parameter properties).
- Keep `export const app`, `serveFrontend` and the `import.meta.main` check in `apps/api/src/server.ts` so tests can import the app without starting a server and production can serve the frontend.
- Put tests next to the code: `*.test.ts(x)`. E2E tests go in `e2e/*.spec.ts`.

## Git workflow

Full rules: `docs/git-workflow.md`.

- `master` = production (deployed), `develop` = integration. Work branches are cut from `develop` and named `<type>/<short-name>` (e.g. `feat/question-list`). PRs go into `develop`; releases are PRs `develop` → `master`.
- Commit messages and PR titles use Conventional Commits: `type(scope): subject` (types `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`, `chore`, `style`, `revert`; scopes `web`, `api`, `e2e`, `docs`, `db`, `deps`). Imperative, lowercase, no trailing period, max 72 characters.
- Update work branches with `git rebase origin/develop`, never by merging `develop` into them; never rebase `develop` or `master`.
- When asked to open a PR, fill in `.github/pull_request_template.md` from the commits and the diff, with real results of the checks you ran.
- PR descriptions and commit bodies always use the why / what style, and the words "Why" and "What" are written out, never only implied:
  - A commit body has `Why:` (the problem or the goal, in plain words) and then `What:` (what was done). Both are always present.
  - In a PR, Summary has `**Why:**` and `**What:**`. Changes has one `###` group per area (for example the menu button, the language toggle), and every group has its own `**Why:**` and `**What:**` with bullets. A group without a why is not allowed; a plain list of changed files is not allowed.
  - Before giving a PR description to the owner, check that Summary and every Changes group contain both words. Do not claim the style was followed if it was not written out.

## Testing expectations

- Every new behaviour gets tests: success, error and edge cases.
- API endpoints: Supertest tests in `apps/api/src`.
- UI: React Testing Library tests that query by role, label or text; mock `fetch` with `vi.stubGlobal`.
- Important user flows across frontend and backend: a Playwright test in `e2e/`.

## Verification commands

```bash
npm run lint        # ESLint for both apps
npm run format      # Prettier writes the formatting
npm run typecheck   # TypeScript for both apps and e2e
npm run test        # Vitest unit tests for both apps
npm run build       # production builds
npm run test:e2e    # Playwright (starts both servers automatically)
npm run verify      # format check + lint + typecheck + test + build
```

Use `-w apps/web` or `-w apps/api` to run a script for one app only. Do not run `npm run dev` yourself: it starts long-running servers and never exits.

## After implementing

- Update `docs/architecture/` after significant changes (new endpoints, data model, storage, folder structure, dependencies).
- Run the relevant verification commands and fix failures you caused.
- Report honestly: list the commands you ran with their real results. Never claim tests passed unless you ran them. Clearly state anything incomplete, skipped or failing.
- Do not commit or push unless the user asks. Never run `git push`.
