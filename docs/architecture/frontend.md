# Frontend (`apps/web`)

React 19 + Vite + Tailwind 4. Decisions: [decisions.md](decisions.md).

02.12.2026: `src/main.tsx` renders `src/App.tsx` inside the router; `App.tsx` has the providers (I18n, Auth, Session through `SessionRoot` in `App.tsx`) and the routes `/login`, `/register` (both in `features/auth/`) and `/` (`HomeRoute` in `App.tsx`, which puts the Auth context and the Dashboard of `features/dashboard/` together). The Dashboard shows the Topic cards from `GET /api/topics` with loading, error and empty states, the mode switch (`self_check` by default, or `quiz`) and the Topic selection; in `quiz` a Topic with `quizEnabled: false` is disabled and, if it was selected, it is unselected with a message. The selection lives in `useTopicSelection` (the loaded Topics in `useTopics`), both called by `DashboardPage`, so that the future setup block can use it; it is not saved and is lost on leaving the page. The setup panel (`SessionSetup`: slider, Difficulty Preset, selected Topics, start button) is on the right from 1024px; on narrower screens it is hidden and a sticky bottom bar (`SessionBar`) sums up the selection, opens the panel as the only content of the page (`useSettingsSheet`: Back and Close buttons, focus moves into the settings and back; removing the last Topic closes it) and starts. The settings view is page state, not a route, so the browser's back button leaves the Dashboard instead of closing it; the preset rules are pure functions in `features/dashboard/presets.ts`, the slider value is in `useQuestionCount` (starts at `min(20, available)`, only goes down by itself, starts again after the selection was empty). A start button calls the `onStart` the Dashboard got from `HomeRoute` (`useStartSession` of `features/session/`): it creates the Session on the server, keeps it and opens `/session`; if the User left the Dashboard while waiting, nothing happens. Meanwhile the buttons are off and say "Starting…", and a failure is shown under them (`useStartRequest`). Between the heading and the Topic list `ShortcutCards` shows two cards, a green warm-up and a yellow review, from `GET /api/sessions/shortcuts` (`useShortcuts`; a Guest does not call it). The warm-up shows `min(5, unknownCount)` Questions, or `min(5, all Questions)` as a random mix when the User has no `Unknown` ones and always for a Guest. The review card is shown only to a User with progress (`hasProgress`), with `forReviewCount`, and its button is off at 0. If the counts fail to load, the cards are not shown. A card button calls `onStartShortcut` (`useStartShortcut` of `features/session/`): `POST /api/sessions/shortcut`, then a `self_check` Session whose Topics are those of the returned Questions; a failure is shown under the cards. `/session` shows the header (mode, "Question N of M", language switch, Finish, progress bar) and the card of the current Question: Topic name and prompt (`QuestionHeading`, which takes the focus on every new Question; text between backticks is shown as code by `InlineText`). Without a Session it opens the Dashboard; a finished Session opens `/session/result` (`SessionResultPage`: the percentage ring of `sessionScorePercent` from `lib/percent.ts`, or a dash with "No answers", the four counts and a link back to the Dashboard). The total is the number of recorded outcomes. Without a Session the result page opens the Dashboard, with a running one it opens `/session`. In `self_check` (`SelfCheck`) the ratings are shown at once and the reference answer on request, and the explanation is not shown. A Guest moves on at once and nothing is sent. For a User the rating is saved with `saveProgress` (gives up after 10 seconds with `network_error`) and the next Question comes after the answer of the server; if saving fails, an error is shown, the ratings stay locked, the answer still counts and "Next question" moves on. A save that ends after its card is gone changes nothing (`useOnPage`). In `quiz` (`Quiz`) a choice locks the options and marks the correct one and a wrong pick; the explanation is shown only after a wrong choice. The choice counts as `known` or `unknown` and is saved for a User (`useSaveAnswer`, shared with Self-Check); the card never moves on by itself, "Next question" waits for the save, and "marked as Known" is said only after the server confirmed it. The running Session is kept in `features/session/` (rules in the pure `sessionReducer`, `useSession` to read it): the queue, the Topic names for the cards, one outcome per passed Question (`known`, `unknown`, `for_review` or `skipped`) and the answer of the current one. Moving on or Finish records the answer, or `skipped` without one; Finish leaves out the Questions not shown; a finished Session no longer changes. A running Session is also kept in `sessionStorage` (`storedSession.ts`, see [session-restore.md](../features/session-restore.md)) and restored after a reload; a finished one is not, and `SessionRoot` tells it who is logged in, so a Session of another viewer is not shown.

## Structure (planned)

```
apps/web/src/
  main.tsx, App.tsx        providers (router, I18n, Auth, Session) and routes
  api.ts                   plain fetch functions, one per endpoint; turns error JSON into a typed ApiError
  features/
    dashboard/             Dashboard page, Topic cards, training setup (mode, slider, Difficulty Preset)
    session/               Session page (Self-Check, Quiz), Session context, Session Result page
    auth/                  Login, Register (email, code and password steps), Auth context
    collections/           (Admin only first) My collections list with create, rename and delete (`CollectionsPage`, `CollectionRow`, `useCollections`) and the Collection editor with the Question list, add, edit and delete (`CollectionEditorPage`, `QuestionItem`, `QuestionForm`, `useCollectionEditor`) and the Import file panel (`ImportPanel`, `useImport`)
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
| `/contact` | Contact us | User only; a Guest is redirected to `/` |
| `/collections`, `/collections/:id` | My collections, Collection editor | `/collections` is implemented (list, create, rename with `PUT`, delete after a confirmation; the error texts for `title_taken` and `limit_reached`); `/collections/:id` is implemented as the editor: the title, the Question count and the Questions in the interface language, falling back to the other language with a note "Only in …"; a foreign or unknown id shows a not-found message. A Question is added, edited (the second language can be added to it) and deleted after a confirmation; the form is checked in the browser the same way as on the server (at least one language with both a question and an answer, an explanation only with a question), and `duplicate_question` and `limit_reached` have their own texts. "Import from file" opens a panel: the Admin chooses a `.md` or `.txt` file (at most 100 kB, checked in the browser), the server previews it (`POST .../import/preview`) and the panel lists every item with its verdict (new, already yours, repeated in the file) and every format error with its line. "Add N questions" calls `.../import/confirm` and is disabled while the file has errors or nothing is new; afterwards the list is loaded again and the panel says how many were added and skipped. Collection titles on the list link to it. Admin only: others are redirected to `/` (`CollectionsRoute` in `App.tsx`, like `AnalyticsRoute`). A menu item "My collections" shows only for an Admin |
| `/login`, `/register` | Auth forms | Controlled forms. `/register` has three steps (see "Registration steps") |

## Rules

- Function components and hooks, Tailwind utility classes, dark theme with blue accents. No UI library.
- `src/index.css` imports Tailwind.
- Every screen handles loading, error and empty states; semantic accessible HTML.
- Use `api.ts` for all requests (relative `/api/...` URLs). No `fetch` inside components.
- UI texts only from `i18n/uk.ts` and `i18n/en.ts` (same keys, typed); API errors are shown by translating `error.code`; a request that does not reach the server, or a 502, 503 or 504 without a code, is `network_error`. Language: first browser language starting with `uk` or `en`, else `en`; saved in `localStorage`; any `localStorage` failure falls back to the default.
- API data contains both languages; components pick the text by the current language. For a private Question a language may be `''` (`Missing translation`): the planned `lib/localized.ts` shows the other language, and prompt, answer and explanation of one Question switch together.
- Types of API responses are imported from `apps/api` with `import type` only.
- The client calculates `sessionScorePercent` (`Known / (total in Session - Skipped)`, half up; dash and "No answers" when the denominator is 0). `reviewedCount`, `readinessPercent` and statuses come from the API.
- Saving a status (`PUT /api/progress/...`) failing must show an error in the interface language, but the answer still counts in the Session Result.
- Guest: no progress requests are made.

## Registration steps (decided 2026-12-14)

`/register` has three steps on one page: email, `Verification code`, password. `RegisterPage` keeps the step, `attemptId` and code in React state only; a reload starts again. Components in `features/auth/`:

- `EmailStep`: asks for the email only; `email_taken` shows a link to log in. The button works when the Human check has given a token, which is sent as `turnstileToken`.
- `CodeStep`: `inputMode="numeric"`, `autoComplete="one-time-code"`, "Resend code" (`ResendButton`, 60-second countdown with `useCountdown`; a `429` with `Retry-After` restarts it with that value; it needs a fresh Human check token too), "Change email". When the code stops working on the password step, this step opens again with the error and resending allowed at once.
- `PasswordStep`: password 8 to 128 characters.
- `StepHeading`: the heading of the last two steps; it takes the focus.
- `TurnstileWidget` and `turnstile.ts`: the Human check (Cloudflare Turnstile) on `EmailStep` and `CodeStep`, with no npm package. `turnstile.ts` loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once and reads the public site key from `VITE_TURNSTILE_SITE_KEY` at build time (outside production, without it, the public Cloudflare test key; in production without it the widget shows an error). A token works once, so after every request the widget is created anew (`key`) and the button stays disabled until the new token arrives. If the script cannot load (for example an ad blocker) the widget shows an error with "Try again". `src/test/setup.ts` installs a fake `window.turnstile` that gives the token `test-token` at once. The `VITE_` variable is public by design; the secret key never goes to the frontend.

After success the User is set and `/` shows `components/VerifiedBanner.tsx` (the flag is passed in router state, `lib/verifiedState.ts`, not in the URL). Functions in `api.ts`: `requestCode`, `checkCode`, `completeRegistration`. The design draft has no screens for the code and password steps.

**Profile photo (`/profile`).** The circle on the profile page is a button (`ProfilePage.tsx`): an image icon on a solid blue background shows on hover and on keyboard focus (always on devices without hover) and a click opens the file picker (`useAvatar.ts`). The browser refuses a file that is not PNG, JPEG or WebP or is over 15 MB before any request. Then `shrinkImage.ts` crops the centre square and shrinks it to at most 512 pixels as WebP (about 30 to 100 KB; the browser does the work, no library), so any photo from a phone fits; a file the browser cannot read shows the general error. Then it asks `POST /api/profile/avatar/sign`, sends the shrunk file straight to Cloudinary (`uploadAvatarFile` in `api.ts`, 30-second timeout) and tells the server the returned `version` with `PUT /api/profile/avatar`; on success the Auth context gets the new `avatarUrl`. "Remove photo" calls `DELETE /api/profile/avatar`. Any failure shows an error under the text and keeps the old photo. `Avatar.tsx` draws the photo, or the first letter of the email when there is no photo or the image does not load; it is used in the header button, the side menu and the profile page.

**Login (`/login`).** `401 invalid_credentials` shows the generic error, `429 too_many_attempts` the "too many attempts" text.

**Later features.** "Who is logged in" must stay in one place, the Auth context (`setUser`, `checking`), which `SessionRoot` passes to the Session provider: it drops the stored Session when the viewer changes.

`/history` (`HistoryRoute` in `App.tsx` puts the shell around `features/history/`; any logged-in account, Admins included, others go to the Dashboard) lists the saved Sessions with delete one, clear all, loading, error and empty states. `/analytics` (`AnalyticsRoute` in `App.tsx`, `features/analytics/`; Admins only, others go to the Dashboard) shows `Total users` and `Topic popularity` from `GET /api/admin/stats`, with loading, error and empty states; its menu item is shown to Admins only. As on History, from 1024px wide and 700px high the page takes the screen height and only its cards scroll, so the footer stays in place.

`features/session/HistorySaver.tsx` saves a finished Session of a logged-in account once; a failed save is not shown and not retried.

During a Session "Previous" (`features/session/SessionPage.tsx`) shows an earlier question read-only (`ReviewedQuestion.tsx`). The viewed index is local state of the page, not part of the reducer, and the current question card stays mounted but hidden, so its state and a running save are not lost.
