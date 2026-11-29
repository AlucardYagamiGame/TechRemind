# Frontend (`apps/web`)

React 19 + Vite + Tailwind 4. Decisions: [decisions.md](decisions.md).

Today: `src/main.tsx` renders `src/App.tsx` (starter page); `src/api.ts` has the functions that call the backend.

## Structure (planned)

```
apps/web/src/
  main.tsx, App.tsx        providers (router, I18n, Auth, Session) and routes
  api.ts                   plain fetch functions, one per endpoint; turns error JSON into a typed ApiError
  features/
    dashboard/             Dashboard page, Topic cards, training setup (mode, slider, Difficulty Preset)
    session/               Session page (Self-Check, Quiz), Session context, Session Result page
    auth/                  Login, Register, Auth context
  components/              small shared components (Button, Card, ...); a component moves here when used a second time
  hooks/                   shared hooks (useI18n, ...)
  lib/                     pure helpers (roundPercent, sessionScorePercent, language detection, suggested Topics)
  i18n/                    uk.ts, en.ts, I18n context
```

Tests sit next to the code (`*.test.tsx`).

## Routes

| Path | Page | Notes |
| --- | --- | --- |
| `/` | Dashboard | Guest and User |
| `/session` | Session | Redirects to `/` if no Session is running |
| `/session/result` | Session Result | Redirects to `/` if there is no result |
| `/login`, `/register` | Auth forms | Controlled forms |

## Rules

- Function components and hooks, Tailwind utility classes, dark theme with blue accents. No UI library.
- `src/index.css` imports Tailwind.
- Every screen handles loading, error and empty states; semantic accessible HTML.
- Use `api.ts` for all requests (relative `/api/...` URLs). No `fetch` inside components.
- UI texts only from `i18n/uk.ts` and `i18n/en.ts` (same keys, typed); API errors are shown by translating `error.code`. Language: first browser language starting with `uk` or `en`, else `en`; saved in `localStorage`; any `localStorage` failure falls back to the default.
- API data contains both languages; components pick the text by the current language.
- Types of API responses are imported from `apps/api` with `import type` only.
- The client calculates `sessionScorePercent` (`Known / (total in Session - Skipped)`, half up; dash and "No answers" when the denominator is 0). `reviewedCount`, `readinessPercent` and statuses come from the API. The 3 suggested Topics are chosen on the client (lowest `readinessPercent`, then Topic name by locale collation of the current language).
- Saving a status (`PUT /api/progress/...`) failing must show an error in the interface language, but the answer still counts in the Session Result.
- Guest: no progress requests are made.
