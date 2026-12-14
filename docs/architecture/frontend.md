# Frontend (`apps/web`)

React 19 + Vite + Tailwind 4. Decisions: [decisions.md](decisions.md).

02.12.2026: `src/main.tsx` renders `src/App.tsx` inside the router; `App.tsx` has the providers (I18n, Auth, Session through `SessionRoot` in `App.tsx`) and the routes `/login`, `/register` (both in `features/auth/`) and `/` (`HomeRoute` in `App.tsx`, which puts the Auth context and the Dashboard of `features/dashboard/` together). The Dashboard shows the Topic cards from `GET /api/topics` with loading, error and empty states, the mode switch (`self_check` by default, or `quiz`) and the Topic selection; in `quiz` a Topic with `quizEnabled: false` is disabled and, if it was selected, it is unselected with a message. The selection lives in `useTopicSelection` (the loaded Topics in `useTopics`), both called by `DashboardPage`, so that the future setup block can use it; it is not saved and is lost on leaving the page. The setup panel (`SessionSetup`: slider, Difficulty Preset, selected Topics, start button) is on the right from 1024px; on narrower screens it is hidden and a sticky bottom bar (`SessionBar`) sums up the selection, opens the panel as the only content of the page (`useSettingsSheet`: Back and Close buttons, focus moves into the settings and back; removing the last Topic closes it) and starts. The settings view is page state, not a route, so the browser's back button leaves the Dashboard instead of closing it; the preset rules are pure functions in `features/dashboard/presets.ts`, the slider value is in `useQuestionCount` (starts at `min(20, available)`, only goes down by itself, starts again after the selection was empty). A start button calls the `onStart` the Dashboard got from `HomeRoute` (`useStartSession` of `features/session/`): it creates the Session on the server, keeps it and opens `/session`; if the User left the Dashboard while waiting, nothing happens. Meanwhile the buttons are off and say "Starting…", and a failure is shown under them (`useStartRequest`). `/session` shows the header (mode, "Question N of M", language switch, Finish, progress bar) and the card of the current Question: Topic name and prompt (`QuestionHeading`, which takes the focus on every new Question; text between backticks is shown as code by `InlineText`). Without a Session it opens the Dashboard; a finished Session opens `/session/result` (`SessionResultPage`: the percentage ring of `sessionScorePercent` from `lib/percent.ts`, or a dash with "No answers", the four counts and a link back to the Dashboard). The total is the number of recorded outcomes. Without a Session the result page opens the Dashboard, with a running one it opens `/session`. In `self_check` (`SelfCheck`) the ratings are shown at once and the reference answer on request, and the explanation is not shown. A Guest moves on at once and nothing is sent. For a User the rating is saved with `saveProgress` (gives up after 10 seconds with `network_error`) and the next Question comes after the answer of the server; if saving fails, an error is shown, the ratings stay locked, the answer still counts and "Next question" moves on. A save that ends after its card is gone changes nothing (`useOnPage`). In `quiz` (`Quiz`) a choice locks the options and marks the correct one and a wrong pick; the explanation is shown only after a wrong choice. The choice counts as `known` or `unknown` and is saved for a User (`useSaveAnswer`, shared with Self-Check); the card never moves on by itself, "Next question" waits for the save, and "marked as Known" is said only after the server confirmed it. The running Session is kept in `features/session/` (rules in the pure `sessionReducer`, `useSession` to read it): the queue, the Topic names for the cards, one outcome per passed Question (`known`, `unknown`, `for_review` or `skipped`) and the answer of the current one. Moving on or Finish records the answer, or `skipped` without one; Finish leaves out the Questions not shown; a finished Session no longer changes. It lives only in memory, and `SessionRoot` tells it who is logged in, so a Session of another viewer is not shown. For a User the Dashboard also shows "Needs attention" (`SuggestedTopics`): the 3 suggested Topics of `features/dashboard/suggestedTopics.ts`, each a button that adds the Topic to the selection or removes it (disabled in `quiz` without a quiz). The header and the side menu belong to `features/auth/AccountShell.tsx`, which `HomeRoute` puts around the Dashboard. A User gets an avatar button (first letter of the email) that opens `AccountMenu` (email, `Admin` badge, Dashboard link, language below 600px, `LogoutButton`). A Guest gets the log in and create account links from 600px; below it they get a menu button instead, and the same menu shows "Guest", "Progress is not saved", the Dashboard link, the language and the two links (the menu is hidden from 600px). Below 600px the language switch of the header is in the menu for both. The menu pushes the content aside from 600px and replaces it below; it closes with its button, Escape or a change of the logged-in User. It stays open while moving between pages (the state is in the Auth context), except below 600px, where it covers the page and closes after a page is chosen. It differs from the design: the email stands in for the name, and Analytics is not listed because that page does not exist yet. Because the menu narrows the main column, the title row of the Dashboard and the mode switch use container queries. `logout` of the Auth context calls `POST /api/auth/logout` and forgets the User only after the server confirms it (on a failure the User stays logged in, because the login cookie is still valid, and the caller gets the `ApiError`). When a User becomes a Guest on the Dashboard, `useTopics` drops the loaded Topics and loads them again, so no `Reviewed` or `Readiness` stays on screen; the selected Topics are kept and the question count starts again. The verified-email banner is shown only to a User. `src/api.ts` has the functions that call the backend and `ApiError`. `/profile` (`features/auth/ProfilePage.tsx`, Users only; others go to the Dashboard) shows the email, the language choice and log out. The side menu is closed when the app is loaded; at every width the avatar opens and closes it, and the profile is reached from its Profile link. On the Dashboard, on screens from 1024px wide and 700px high (the `fit-screen` variant of `src/index.css`), the page takes the screen height and only the list of Topic cards scrolls; if the session setup panel does not fit, the part between its title and the start button scrolls, so the button stays in view. Every area that scrolls by itself (Topic list, setup panel) reserves its scrollbar gutter. On smaller screens the whole page scrolls. The shell is one CSS grid with the columns menu and content. The columns change at once and only the menu panel slides (`transform`), so the content is laid out once and no scrollbar flashes during the animation; the menu width is set once, in `--side-panel` of `src/index.css`, and follows the screen between 224px and 272px. ESLint wraps long Tailwind class lists; parts that depend on state are joined with `classes` of `src/lib/classes.ts`. `checking` of the Auth context keeps a reload of the page from redirecting before the login is known. The other screens below are not built yet.

## Structure (planned)

```
apps/web/src/
  main.tsx, App.tsx        providers (router, I18n, Auth, Session) and routes
  api.ts                   plain fetch functions, one per endpoint; turns error JSON into a typed ApiError
  features/
    dashboard/             Dashboard page, Topic cards, training setup (mode, slider, Difficulty Preset)
    session/               Session page (Self-Check, Quiz), Session context, Session Result page
    auth/                  Login, Register (email, code and password steps), Auth context
  components/              small shared components (Button, Card, ...); a component moves here when used a second time
  hooks/                   shared hooks (useI18n, ...)
  lib/                     pure helpers (roundPercent, sessionScorePercent, language detection)
  i18n/                    uk.ts, en.ts, I18n context
```

Tests sit next to the code (`*.test.tsx`).

### Folder rules (see [decisions.md](decisions.md), 2026-12-02)

1. **Needed by one feature:** it lives in that feature's folder, `features/<name>/`.
2. **Needed by two or more features:** it moves to `components/`, `hooks/` or `lib/`.
3. **Imports go one way:** features import from the shared folders. Shared folders (`components/`, `hooks/`, `lib/`, `i18n/`) never import from `features/`, and a feature never imports from another feature. `main.tsx` and `App.tsx` put the features together: a component that combines features (`SessionRoot` and the `*Route` components) is written in `App.tsx`, never in a new file in `src/`. ESLint checks this rule (`apps/web/eslint.config.js`; add a new feature folder to its `features` list).

## Routes

| Path | Page | Notes |
| --- | --- | --- |
| `/` | Dashboard | Guest and User |
| `/session` | Session | Redirects to `/` if no Session is running |
| `/session/result` | Session Result | Redirects to `/` if there is no result |
| `/login`, `/register` | Auth forms | Controlled forms. `/register` has three steps (see "Registration steps") |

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

## Registration steps (decided 2026-12-14)

`/register` has three steps on one page: email, `Verification code`, password. `RegisterPage` keeps the step, `attemptId` and code in React state only; a reload starts again. Components in `features/auth/`:

- `EmailStep`: asks for the email only; `email_taken` shows a link to log in.
- `CodeStep`: `inputMode="numeric"`, `autoComplete="one-time-code"`, "Resend code" (`ResendButton`, 60-second countdown with `useCountdown`; a `429` with `Retry-After` restarts it with that value), "Change email". When the code stops working on the password step, this step opens again with the error and resending allowed at once.
- `PasswordStep`: password 8 to 128 characters.
- `StepHeading`: the heading of the last two steps; it takes the focus.

After success the User is set and `/` shows `components/VerifiedBanner.tsx` (the flag is passed in router state, `lib/verifiedState.ts`, not in the URL). Functions in `api.ts`: `requestCode`, `checkCode`, `completeRegistration`. The design draft has no screens for the code and password steps.

**Login (`/login`).** `401 invalid_credentials` shows the generic error, `429 too_many_attempts` the "too many attempts" text.

**Later features.** The merge of Guest progress ([guest-progress-sync.md](../features/guest-progress-sync.md)) must also run after the automatic login at the end of registration: so "the User became logged in" happens in one place, the Auth context (`setUser`), and not in the pages.

`/history` (`HistoryRoute` in `App.tsx` puts the shell around `features/history/`; any logged-in account, Admins included, others go to the Dashboard) lists the saved Sessions with delete one, clear all, loading, error and empty states. `/analytics` (`AnalyticsRoute` in `App.tsx`, `features/analytics/`; Admins only, others go to the Dashboard) shows `Total users` and `Topic popularity` from `GET /api/admin/stats`, with loading, error and empty states; its menu item is shown to Admins only. As on History, from 1024px wide and 700px high the page takes the screen height and only its cards scroll, so the footer stays in place.

`features/session/HistorySaver.tsx` saves a finished Session of a logged-in account once; a failed save is not shown and not retried.
