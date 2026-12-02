# Frontend (`apps/web`)

React 19 + Vite + Tailwind 4. Decisions: [decisions.md](decisions.md).

02.12.2026: `src/main.tsx` renders `src/App.tsx` inside the router; `App.tsx` has the providers (I18n, Auth, Session through `src/SessionRoot.tsx`) and the routes `/login`, `/register`, `/verify-email` (all in `features/auth/`) and `/` (`src/HomePage.tsx`, which puts the Auth context and the Dashboard of `features/dashboard/` together). The Dashboard shows the Topic cards from `GET /api/topics` with loading, error and empty states, the mode switch (`self_check` by default, or `quiz`) and the Topic selection; in `quiz` a Topic with `quizEnabled: false` is disabled and, if it was selected, it is unselected with a message. The selection lives in `useTopicSelection` (the loaded Topics in `useTopics`), both called by `DashboardPage`, so that the future setup block can use it; it is not saved and is lost on leaving the page. The setup panel (`SessionSetup`: slider, Difficulty Preset, selected Topics, start button) is on the right from 1024px; on narrower screens it is hidden and a sticky bottom bar (`SessionBar`) sums up the selection, opens the panel as the only content of the page (`useSettingsSheet`: Back and Close buttons, focus moves into the settings and back; removing the last Topic closes it) and starts. The settings view is page state, not a route, so the browser's back button leaves the Dashboard instead of closing it; the preset rules are pure functions in `features/dashboard/presets.ts`, the slider value is in `useQuestionCount` (starts at `min(20, available)`, only goes down by itself, starts again after the selection was empty). A start button calls the `onStart` the Dashboard got from `HomePage` (`useStartSession` of `features/session/`): it creates the Session on the server, keeps it and opens `/session`; if the User left the Dashboard while waiting, nothing happens. Meanwhile the buttons are off and say "Starting…", and a failure is shown under them (`useStartRequest`). `/session` has so far only the header (mode, "Question N of M", Finish, progress bar); without a Session, and after Finish until the Session Result page exists, it opens the Dashboard. `saveProgress` in `api.ts` (saving gives up after 10 seconds with `network_error`) and `sessionScorePercent` in `lib/percent.ts` are ready, and no screen uses them yet. The running Session is kept in `features/session/` (rules in the pure `sessionReducer`, `useSession` to read it): the queue, the Topic names for the cards, one outcome per passed Question (`known`, `unknown`, `for_review` or `skipped`) and the answer of the current one. Moving on or Finish records the answer, or `skipped` without one; Finish leaves out the Questions not shown; a finished Session no longer changes. It lives only in memory, and `SessionRoot` tells it who is logged in, so a Session of another viewer is not shown. For a User the Dashboard also shows "Needs attention" (`SuggestedTopics`): the 3 suggested Topics of `features/dashboard/suggestedTopics.ts`, each a button that adds the Topic to the selection or removes it (disabled in `quiz` without a quiz). The header and the side menu belong to `features/auth/AccountShell.tsx`, which `HomePage` puts around the Dashboard. A User gets an avatar button (first letter of the email) that opens `AccountMenu` (email, `Admin` badge, Dashboard link, language below 600px, `LogoutButton`). A Guest gets the log in and create account links from 600px; below it they get a menu button instead, and the same menu shows "Guest", "Progress is not saved", the Dashboard link, the language and the two links (the menu is hidden from 600px). Below 600px the language switch of the header is in the menu for both. The menu pushes the content aside from 600px and replaces it below; it closes with its button, Escape, a chosen page or a change of the logged-in User. It differs from the design: the email stands in for the name, and Profile, History and Analytics are not listed because those pages do not exist. Because the menu narrows the main column, the title row of the Dashboard and the mode switch use container queries. `logout` of the Auth context calls `POST /api/auth/logout` and forgets the User only after the server confirms it (on a failure the User stays logged in, because the login cookie is still valid, and the caller gets the `ApiError`). When a User becomes a Guest on the Dashboard, `useTopics` drops the loaded Topics and loads them again, so no `Reviewed` or `Readiness` stays on screen; the selected Topics are kept and the question count starts again. The verified-email banner is shown only to a User. `src/api.ts` has the functions that call the backend and `ApiError`. The other screens below are not built yet.

## Structure (planned)

```
apps/web/src/
  main.tsx, App.tsx        providers (router, I18n, Auth, Session) and routes
  api.ts                   plain fetch functions, one per endpoint; turns error JSON into a typed ApiError
  features/
    dashboard/             Dashboard page, Topic cards, training setup (mode, slider, Difficulty Preset)
    session/               Session page (Self-Check, Quiz), Session context, Session Result page
    auth/                  Login, Register, CheckEmail (the "check your email" block with the Resend button), VerifyEmail page, Auth context
  components/              small shared components (Button, Card, ...); a component moves here when used a second time
  hooks/                   shared hooks (useI18n, ...)
  lib/                     pure helpers (roundPercent, sessionScorePercent, language detection)
  i18n/                    uk.ts, en.ts, I18n context
```

Tests sit next to the code (`*.test.tsx`).

### Folder rules (see [decisions.md](decisions.md), 2026-12-02)

1. **Needed by one feature:** it lives in that feature's folder, `features/<name>/`.
2. **Needed by two or more features:** it moves to `components/`, `hooks/` or `lib/`.
3. **Imports go one way:** features import from the shared folders. Shared folders (`components/`, `hooks/`, `lib/`, `i18n/`) never import from `features/`, and a feature never imports from another feature. `main.tsx` and `App.tsx` put the features together. ESLint checks this rule (`apps/web/eslint.config.js`; add a new feature folder to its `features` list).

## Routes

| Path | Page | Notes |
| --- | --- | --- |
| `/` | Dashboard | Guest and User |
| `/session` | Session | Redirects to `/` if no Session is running |
| `/session/result` | Session Result | Redirects to `/` if there is no result |
| `/login`, `/register` | Auth forms | Controlled forms. `/register` shows the "Check your email" state after a successful registration (see below) |
| `/verify-email` (new) | Result of a `Verification link` | Reads `?token=...`; Guest and User; see "Email verification screens" |

## Rules

- Function components and hooks, Tailwind utility classes, dark theme with blue accents. No UI library.
- `src/index.css` imports Tailwind.
- Every screen handles loading, error and empty states; semantic accessible HTML.
- Use `api.ts` for all requests (relative `/api/...` URLs). No `fetch` inside components.
- UI texts only from `i18n/uk.ts` and `i18n/en.ts` (same keys, typed); API errors are shown by translating `error.code`; a request that does not reach the server, or a 502, 503 or 504 without a code, is `network_error`. Language: first browser language starting with `uk` or `en`, else `en`; saved in `localStorage`; any `localStorage` failure falls back to the default.
- API data contains both languages; components pick the text by the current language.
- Types of API responses are imported from `apps/api` with `import type` only.
- The client calculates `sessionScorePercent` (`Known / (total in Session - Skipped)`, half up; dash and "No answers" when the denominator is 0). `reviewedCount`, `readinessPercent` and statuses come from the API. The 3 suggested Topics are chosen on the client (lowest `readinessPercent`, then Topic name by locale collation of the current language).
- Saving a status (`PUT /api/progress/...`) failing must show an error in the interface language, but the answer still counts in the Session Result.
- Guest: no progress requests are made.

## Email verification screens (decided 2026-11-29, built 2026-12-02)

New functions in `api.ts`: `register({ email, password, language })`, `resendVerification({ email, language })`, `verifyEmail(token)`; `login` unchanged. `language` is the current interface language. Response types come from `apps/api` with `import type`. `ApiError` also carries the `Retry-After` value when the server sends it (optional, used by the countdown).

**Register (`/register`).** After `201` the form is replaced by the `CheckEmail` block in the same route: the text "We sent an email to <address>. Click the link in it to confirm your email; it works for 24 hours. Check the Spam folder.", a "Resend email" button with the 60-second countdown, and a link to log in. The User is NOT logged in and the Auth context is not changed. After `502 email_send_failed` the form stays and shows the error text with the Resend button (no countdown), because the account (or the new password) is already saved on the server; the `CheckEmail` block is not shown, as its text says that an email was sent. `503 email_daily_limit_reached` and `429 too_many_attempts` show the error text only; the form stays. The fields are also checked in the browser before the request (email shape, password 8 to 128 characters). A reload loses the block (the User can use "Resend email" from the login error or register again).

**Resend button.** One component in `features/auth/` (Register, Login and the verify page all belong to that feature; folder rule 1) with a `useCountdown(seconds)` hook next to it. It starts at 60 after a successful request, shows "Resend email in 42 s" and is disabled during the countdown (`disabled` plus the visible text); the screen-reader announcement is a polite `role="status"` message that changes only when the email is sent or fails, not every second. The countdown is only a convenience: the server enforces the limits, and a `429` shows the "too many attempts" text (and, with `Retry-After`, restarts the countdown with that value). After a successful resend the neutral confirmation "If this email is waiting for confirmation, we sent a new email" is shown (the same text for every case, as the API answers the same).

**Login (`/login`).** `401 invalid_credentials` shows the generic error. `403 email_not_verified` shows "Your email is not verified yet" and the Resend button for the email typed in the form (no new field). `429 too_many_attempts` shows the "too many attempts" text. The password field is kept; no cookie is set by a refused login.

**Verify page (`/verify-email`).** On mount it reads `token` from the query string, immediately removes it from the address (`navigate(path, { replace: true })`, so the token stays out of the history and out of `Referer` headers), and calls `verifyEmail(token)` exactly once (a ref guard, because React StrictMode runs effects twice in development and the second call would fail: the link works once). States: loading ("Confirming your email..."); success: the Auth context gets the User, the app navigates to `/` with `replace` and the page there shows a dismissible confirmation (`role="status"`) "Your email is verified, you are logged in" (`components/VerifiedBanner.tsx`; the flag is passed in router state, `lib/verifiedState.ts`, not in the URL; the Dashboard shows it). Failure to confirm for another reason (no connection, a server error, a rate limit): "We could not confirm your email", the translated error and a "Try again" button that sends the same token (kept in memory only). A link that cannot be used (`invalid_or_expired_link`, `validation_error`, a missing token): the translated error "This link no longer works (expired, already used or replaced by a newer email)", a small form with an email field and the "Resend email" button (the page does not know the email), and links to the Dashboard and to log in. The User is not logged in on error.

**i18n keys (typed, same keys in `uk.ts` and `en.ts`).** Error codes, by `error.code`: `email_not_verified`, `invalid_or_expired_link`, `email_send_failed` ("We could not send the email, try again with Resend"), `email_daily_limit_reached` ("We cannot send emails right now, please try again later"), and the existing `too_many_attempts`, `invalid_credentials`, `email_taken`, `too_many_requests` (429 from the general limit of `/api`, any call: "Too many requests, please wait a moment"). Screens: `auth.checkEmail.title`, `auth.checkEmail.text` (with the address), `auth.checkEmail.spamHint`, `auth.resend.button`, `auth.resend.countdown` (with seconds), `auth.resend.confirmation`, `auth.verify.loading`, `auth.verify.success`, `auth.verify.loadingHint`, `auth.verify.errorTitle`, `auth.verify.errorText`, `auth.verify.failedTitle`, `auth.verify.retry`, `auth.verify.emailLabel`, `auth.verify.toDashboard`, `auth.verify.dismiss`, `auth.login.emailNotVerified`. Texts only from the dictionaries; the email itself is built by the server, not by these dictionaries.

**Later features.** The merge of Guest progress ([guest-progress-sync.md](../features/guest-progress-sync.md)) must also run after the automatic login by a `Verification link`: so "the User became logged in" happens in one place, the Auth context (`setUser`), and not in the pages.
