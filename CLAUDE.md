@AGENTS.md
@docs/glossary.md

# Where to read (when the task needs it, not upfront)
- What to build: docs/requirements.md. Read before planning or changing behaviour.
- Decisions: docs/architecture/decisions.md. Newest first; a "This replaces…" or "Renamed from…" note means the older rule is no longer current.
- System parts: docs/architecture/README.md, backend.md, frontend.md, data-model.md.

# Commands
- Full check: npm run verify (format check, lint, typecheck, unit tests, build). E2E separately: npm run test:e2e.
- One app: add -w apps/api or -w apps/web. One test file: npm run test -w apps/api -- path/to/file.test.ts

# Workflow
- A feature goes /plan-feature, then /implement, then /verify. I start each step; do not start the next one without my clear go-ahead.
- Implementing roles run their own checks (see backend.md / frontend.md). For an independent full check, use the verifier role.
- Facts about the code and check results come only from files you read or commands run in this session. If you have not checked, say so.
- Do not ask me to run what you can check yourself. git add, commit and push are mine.
- Keep answers short; show plans and check results in full, code and diffs only when I ask.

# Gotchas
- Without BREVO_API_KEY the Verification link is only logged; production refuses to start without BREVO_API_KEY and EMAIL_FROM.
- Log unexpected errors only through logError (apps/api/src/http/safe-error-log.ts); never log query params, query error messages or pg detail.
- Integration tests need DATABASE_URL_TEST (a separate Neon branch); without it they are skipped.
