# Decisions

The decision log. Keep it up to date.

## How to document a decision

Add a short entry for every significant decision: new endpoints, data model, storage, dependencies, folder structure. Newest first.

```markdown
### YYYY-MM-DD — Short title

- **Context:** What problem or requirement led to this decision?
- **Decision:** What did you choose?
- **Alternatives:** What else did you consider, and why not?
- **Consequences:** What becomes easier or harder?
```

## Decision log

### 2026-12-22 — Side menu open by default, Finish next to Previous on phones, a toast after adding Questions

- **Context:** Users did not find the side menu, the Finish button on phones sat far below the question, and adding Questions gave little or no feedback.
- **Decision (owner):** The side menu opens on the first load, after login, registration and password reset, at every width (on phones it covers the page until closed); logout still closes it. This replaces "Side menu closed by default at every width". Below 600px Finish is red text on the right of Previous, on the same line; the large Finish button under the question stays for 600-1023px. After a manual add or an import that adds Questions, a small green toast (`features/collections/AddedToast.tsx`) shows what was added and closes after 4 seconds or with ✕.
- **Alternatives:** Open only from 600px (keeps the Dashboard visible on phones; not chosen). An inline success line or a modal instead of the toast.
- **Consequences:** On phones the first screen is the menu. The import panel still shows its "Added / Skipped" line under the toast.

### 2026-12-21 — Public Topics and Questions are cached in memory

- **Context:** Neon free bills compute while the database is awake, and every request that reads it wakes it. Guests browsing Topics or training read only public content, which is the same for everyone.
- **Decision:** `topics/repository.ts` (`listTopics`) and `sessions/repository.ts` (not retired Topics, public not retired Questions with their Topic, their quiz options) load the public content once per process and filter it in memory. A failed load is not kept, the next call tries again. Per-user queries are not cached.
- **Alternatives:** A shared cache module or a library (more code for the same result); loading at start (more code in `server.ts`, saves only the first query); no cache (guests keep Neon awake).
- **Consequences:** Public content changes only through the seed, which runs at start, so the cache cannot go stale; a manual edit in the database shows after a restart. Guests no longer wake Neon; signed-in requests still do through the session check.

### 2026-12-21 — Readiness of My topics

- **Context:** The cards of My topics (Collections) on the Dashboard had no Readiness ring, though answers to their Questions are saved with dates.
- **Decision (owner):** Same logic as for public Topics: `GET /api/collections` returns `reviewedCount` and `readinessPercent` for each Collection (decayed `known` Questions of the Collection / its Questions, rounded half up, from `question_progress`). The Dashboard card shows the same ring. No new table or endpoint.
- **Alternatives:** Also showing it on the My topics page (not chosen).
- **Consequences:** The My topics page rows still show no percentage.

### 2026-12-21 — Activity page and the daily counts table

- **Context:** The owner wanted a page that shows the study streak, what fades today and the Topics from the weakest. The History keeps Sessions for only 30 days, so a year graph cannot be built from it.
- **Decision (owner):** New table `activity_days` (`userId`, `day` as a UTC date, `answerCount`; primary key `(userId, day)`, migration `0009`). `saveStatus` adds 1 to today's row after it saves the status. `GET /api/progress/activity` returns the days of the last year with answers, the Topics with progress and whether the User answered today. A Topic counts as fading when a `known` Question drops to `for_review` within 1 day (today) or 7 days, calculated with `domain/decay.ts`. The page is `/activity` (`features/progress/`, any logged-in account).
- **Alternatives:** Skipping the year graph (rejected by the owner).
- **Consequences:** The graph starts empty on release and cannot be filled for earlier days. The two writes of `saveStatus` are not in a transaction, so a failed second write loses one count at most. A day is a UTC day, so the streak can end a few hours earlier or later than the User's local midnight.

### 2026-12-21 — My topics count in the History

- **Context:** A Session of Collections (My topics) was not saved in the History, and in a mixed Session the Collection part was lost.
- **Decision (owner):** This replaces the sentence "A Session of Collections only is not saved in the History" of the 2026-12-20 decision "My topics". `training_sessions` gets `collectionIds` (uuid array, default empty, migration `0008`). `POST /api/training-sessions` accepts `collectionIds` next to `topicSlugs` (at least one of the two); the Collections must belong to the caller, otherwise `404`. `GET` returns `collections: [{ id, title }]` with the current title. The web app sends the ids (`HistorySaver.tsx`) and `HistoryItem.tsx` shows Topic names and Collection titles together.
- **Alternatives:** Saving a title snapshot (rejected by the owner: more code, and the name would never update).
- **Consequences:** A Collection that was deleted disappears from the line, as retired Topics do; a line with nothing left shows an empty heading. Earlier Collection-only Sessions were never saved and cannot be recovered.

### 2026-12-21 — Password reset with the registration code system

- **Context:** A User who forgot the password could not get back into the account. The planned feature is in [password-reset.md](../features/password-reset.md).
- **Decision (owner):** The same email `Verification code` as in registration (15 minutes, one use, 5 wrong entries, bound to the `attemptId`, same email limiters, Human check and daily cap). `registration_codes` gets a `purpose` column (`registration` or `reset`, check constraint, default `registration`, migration `0007`); a code works only for its own purpose. Three routes under `/api/auth/password-reset/`: `request-code`, `check-code`, `complete` (`check-code` exists so the frontend reuses the registration code step). The request answers the same for a known and an unknown email: the code row is always stored, the email is sent in the background and only for a verified account. `complete` sets the new hash, deletes all sessions of the User, creates a new one and logs the User in, in one transaction. Frontend: `/forgot-password` reuses `EmailStep`, `CodeStep` and `PasswordStep` through a `flow` prop. Entry points: a "Forgot the password?" link on the login card, which replaces the Guest line there, and a Password card on Profile.
- **Alternatives:** An emailed reset link (rejected: needs a new token table and email flow). A separate table for reset codes (rejected: one column is enough).
- **Consequences:** Reset emails count against the same daily cap as registration emails. A failed background send is only logged; the User can press "Resend code". Unverified accounts get no reset email. Logging in as the Guest is still possible from the register page.

### 2026-12-20 — Generate translations with DeepL

- **Context:** Many Collection Questions have one language only. The owner wants one button that adds the missing language, without generating new content. AI question generation was tried on the free plans and dropped: free chat models were overloaded or out of quota after a few uses.
- **Decision (owner):** "Generate translations" on a Collection row translates only what is missing, per Question: the whole other language, or only a missing explanation. Machine translation services, not chat models: DeepL API Free only (500,000 characters a month; the owner does not want Microsoft Azure Translator as a backup), plain `fetch`, no new dependency. Code blocks and Source lines are not translated. Existing text is never overwritten. Duplicates are saved and reported after the whole translation is saved (same language only). Admin only for now, like all of My topics.
- **Alternatives:** AI chat models (rejected, see above); a preview before saving (rejected: nothing new is invented and every translation can be edited); skipping duplicates (rejected by the owner: save them and report).
- **Consequences:** The texts of the translated Questions are sent to DeepL. When its monthly limit is used up, translation is not available until the next month. Monthly free limits cap the volume; a request over 100,000 characters is refused.

### 2026-12-19 — Import AI cleaning with Gemini as a fallback

- **Context:** Text pasted from an AI chat comes in unpredictable formats (numbering, `Q:` labels, bold questions), and the strict parser rejects it or keeps the markdown in the question.
- **Decision (owner):** The deterministic parser always runs first and unwraps a question line wrapped whole in `**` or `__`. Only when the preview has format errors or no items, the owner may press "Fix the format with AI": the server calls Gemini Flash with plain `fetch` (no SDK, no new dependency), gets JSON in a fixed schema, drops items whose words are not taken from the source text, and returns canonical Import file text. Preview and confirm stay as they are, so the client still never sends parsed items and the AI never writes to the database. `GEMINI_API_KEY` is optional; without it the endpoint answers `503 ai_unavailable`. AI translation ("Add language") is a separate feature.
- **Alternatives:** AI on every import — slower, uses quota and sends every text to Google. A more tolerant parser only — free, but never covers every format.
- **Consequences:** The text of a cleaned import is sent to Google; on the free tier Google may use it, so the UI says so next to the button, and opening the feature to Users needs a paid key or explicit consent. The AI calls need their own rate limit.

### 2026-12-18 — The Collection editor fits the screen like History

- **Context:** On desktop the footer followed the page content of the Collection editor and moved when the paste area opened or closed.
- **Decision (owner):** The editor route uses `AccountShell fitScreen`, like History: the title and the button row stay in place and the add form, the paste area and the Question list scroll in their own area, so the footer stays at the bottom. The footer itself does not change (sticky only below 1024px, no background on desktop).
- **Alternatives:** A sticky footer on every screen with a solid or blurred background: rejected by the owner, it hid the page and changed the look of the footer.
- **Consequences:** Below the `fit-screen` size (1024 × 700) the whole page scrolls as before.

### 2026-12-18 — CI runs the checks as parallel jobs

- **Context:** One CI job ran `npm run verify`, so every check waited for the one before it, and the whole run took about 1.5 minutes.
- **Decision (owner):** `ci.yml` runs one job per check in parallel: format check, lint, typecheck, web tests, API tests and build, each with its own `npm ci`. A final job named `verify` needs all of them and fails unless every one passed, so the check name `verify` stays the same for branch rules and for Render's `checksPass`. `npm run verify` stays the local full check. This replaces the `npm run verify` step of "2026-11-27 — CI and deploy are configured in the repository".
- **Alternatives:** One job with `npm run verify` — simplest, but slowest. A faster test DOM (happy-dom) — a new dependency, and some tests might behave differently.
- **Consequences:** The wait is about the slowest single check plus setup, but a run uses more runner minutes, because each job installs packages again.

### 2026-12-17 — Private Collections, Admin first

- **Context:** The planned feature `docs/features/personal-collections-import.md` is built first for the owner's Admin account, then opened to Users. Neon and Render free (512 MB RAM, one process) are used, so the work per request and the stored volume must stay small. This builds on "2026-11-28 — Question ownership is ready for personal Collections".
- **Decision (owner):**
  - New table `collections` (`ownerId`, `title`) and `questions.collectionId` (cascade on delete). Private Questions have `ownerId` and `collectionId` and no `topicId`; public ones have no `collectionId`. A Collection delete removes its Questions, their `quiz_options` and `question_progress`.
  - A missing language is stored as `''` (columns stay `NOT NULL`), so public queries and types do not change. A database check requires, for a private Question, a non-empty prompt and answer in at least one language. The API keeps `{ uk, en }`; the client shows the interface language and falls back to the other (`lib/localized.ts`).
  - Access: `requireUser` and `requireAdmin` on every `/api/collections` route (no environment variable). Opening it to Users later removes `requireAdmin`. Done on 2026-12-20: all `/api/collections` routes use `requireUser` only, and the web shows My topics to every signed-in User.
  - Limits per role are constants in `config/collection-limits.ts`: User 20 Collections, 100 Questions per Collection, 100 items per import; Admin 50, 200, 200; 5,000 characters per field. There is no separate total limit. A write limiter (60 per minute per account) goes in `config/rate-limits.ts`.
  - Every repository function takes the owner id and puts it in `WHERE`; a question-level query filters on the Question id, the Collection id and the owner. A foreign id is `404`, never `403`.
  - Import: the browser reads the file and sends JSON `{ content }` (the 100 kB `express.json()` limit applies, no `multer`). A pure parser in `domain/` (line based, fenced code is plain text). The preview writes nothing; the confirm sends the same content, the server parses and checks again and writes in one transaction. The client never sends parsed items.
  - Duplicates: exact match of the normalised prompt, per language, only among the owner's own Questions (all Collections) and the file itself; never against other accounts. An exact `Duplicate` is never added. The matcher is a pure function without any owner logic, so the public question requests feature can reuse it.
  - Edits use `PUT`: `origin-check.ts` covers only POST, PUT and DELETE, and a `PATCH` would skip the check.
  - `POST /api/sessions` accepts `collectionIds` (Self-Check only; `quiz` gives `400 quiz_not_enabled`); `PUT /api/progress/:questionId` also accepts the caller's own private Questions. The shortcuts stay public only. A Session of Collections only is not saved in the History.
  - No new dependency.
- **Alternatives:** Nullable language columns or a translations table (public session code and types would change). Similar-text duplicates in the first version (millions of comparisons on one free CPU for 200 items against thousands of Questions; the threshold is not tested on Ukrainian text). An env var for the access gate (not a limit, and a hard-coded check is simpler). `PATCH` and a change to the Origin check. Multipart upload with `multer` (a dependency, and the file would pass through Render). A server-side preview state (the stateless confirm cannot be tampered with).
- **Consequences:** A user can store at most 2,000 Questions (20 x 100) and the Admin 10,000; with many Users the free Neon storage can fill, so a global ceiling or lower limits may be needed before the feature opens. Similar duplicates, a second-language file for existing Questions, the AI prompt generator and any AI check are later. The ER diagram and `data-model.md` get the new table and column.

### 2026-12-16 — Profile photo stored in Cloudinary with a signed upload

- **Context:** A User should be able to add their own picture. The rules: no new npm dependencies, nothing that could infect the site, as simple as possible. Neon and Render free are already used.
- **Decision (owner):** The photo is stored in Cloudinary. The browser sends the file straight to Cloudinary, so the Express server never receives or parses it. `POST /api/profile/avatar/sign` signs the upload parameters (SHA-1 of the sorted parameters plus the API secret, with `node:crypto`); the public id is fixed (`avatars/<userId>`) with `overwrite`, so a new photo replaces the old one and nothing piles up. The limits (only png, jpg, webp; no SVG; a maximum size; crop to a square) are set in a signed upload preset in Cloudinary, because this server cannot check the file. `PUT /api/profile/avatar` takes only a `version` number and builds the address itself, so a client cannot store any URL. `DELETE` calls the signed `destroy` and then clears the column. Without the four `CLOUDINARY_*` variables the endpoints answer 503 `avatar_unavailable`. New column `users.avatar_url` (migration `0005`). Plain `fetch` with `AbortSignal.timeout`, like Turnstile and Brevo: **no new dependency**. The first letter of the email stays the default picture and is not part of this change.
- **Alternatives:** The file in Neon (`bytea`): no new service, but the server must check magic bytes and re-encode (`file-type`, `sharp`: two dependencies). Cloudflare R2 or another bucket: new keys, a public address, deleting old files, an SDK or hand-made signing. Gravatar through the server: an extra endpoint with a cache and a limit; dropped by the owner. DiceBear or Multiavatar: not needed, the initial letter exists. Uploading through the server (`multer`): the file would pass through Render.
- **Consequences:** The browser of a User loads the picture from `res.cloudinary.com`, so Cloudinary sees the IP address. The user id appears in the address. If a CSP is ever added, `img-src` needs `res.cloudinary.com`. The created account and the upload preset (signed, allowed formats, size limit, crop, overwrite) must be made by the owner in the Cloudinary console. Google or other sign-in could later put its own picture into the same `avatar_url`. The profile page and the menu follow in a later change.

### 2026-12-16 — The limit of `/api/contact` is per account, and a sent message shows a confirmation card

- **Context:** The limit of 3 messages an hour was counted per IP address, so Users behind one address (a school, a dormitory) shared it, and one User could still send more from several addresses. The confirmation was a small note under the form that was easy to miss, so a message could be sent twice by mistake.
- **Decision (owner):** The limiter key is the logged-in User (`userId`); only logged-in Users can send. The value stays 3 an hour. After a message is sent, the form is replaced with a card with an envelope, "Message sent" and the button "Send another message?".
- **Alternatives:** A second limit of one message a minute: not added, the card already prevents accidental repeats.
- **Consequences:** The counter is in memory and resets on restart or deploy, as the other limits do.

### 2026-12-16 — The running Session survives a reload in `sessionStorage`

- **Context:** Pressing F5 in the middle of a Session loses it for every viewer (Guest, User and Admin), which breaks training.
- **Decision (owner):** One rule for all roles: the running Session is kept in `sessionStorage` (one tab; closing the tab ends it). No `localStorage` for progress and no merge of Guest answers on registration, so `POST /api/progress/merge` is not built. Built: see [session-restore.md](../features/session-restore.md). This replaces "the Session lives only in memory and is lost on reload" in the entries of 2026-12-02 ("The running Session lives in the session feature" and the routing entry) and the plan to save Guest progress in `localStorage`.
- **Alternatives:** `localStorage` — survives closing the tab and a logout, so a Session could be shown to the next viewer. Only for Guests — two rules for one behaviour. Server-side Sessions — the server stores none and would need a new table.
- **Consequences:** Only `features/session/` changes. The stored Session carries its owner (`Guest` or account id) and is removed on logout or when the viewer changes; a Guest's Session is dropped after login. `features/session/storedSession.ts` reads (with a shape check), writes and clears the key `techremind.session`; every `sessionStorage` error is ignored. Only a running Session is stored, a finished one is removed. `SessionProvider` takes `checking` from the Auth context: until the account is known nothing is removed and `/session` renders nothing instead of redirecting.

### 2026-12-15 — Human check (Cloudflare Turnstile) on every request for a `Verification code`

- **Context:** The security report (finding F2) shows that a few IP addresses can use up the daily email cap and block new registrations for everyone. Limits per IP address do not stop that (they are bypassed by changing the address) and punish real Users behind one address.
- **Decision (owner):** `POST /api/auth/register/request-code` needs a `turnstileToken` from a Cloudflare Turnstile widget (free). The server checks it with `siteverify` before the limiters, the daily cap and the account lookup. No new npm dependency: the script is loaded directly and the check is a `fetch`. The widget is on the email step and on the code step, so "Resend code" needs a new token too. If Cloudflare cannot be reached, the request is refused with 503 `captcha_unavailable` (fails closed). `TURNSTILE_SECRET_KEY` is required in production; outside production the public Cloudflare test secret and test site key are used. The public site key comes from `VITE_TURNSTILE_SITE_KEY` at build time. The limit per IP for emails was removed in the entry below.
- **Alternatives:** Tighter limits per IP: still bypassable and worse for shared addresses. Skipping the check for "Resend code" with a known `attemptId`: every resend moves the code's expiry, so one passed check could feed 5 emails an hour to one address without end. Failing open when Cloudflare is down: bots get in exactly then, with only the 250 cap left. `envDir: '../..'` for Vite: the root `.env` has `NODE_ENV=development`, which made `vite build` produce a development bundle (611 kB instead of 362 kB).
- **Consequences:** Registration depends on Cloudflare: if it is down or blocked (for example by an ad blocker) a visitor cannot register, and the page says so. The visitor's IP address and browser data go to Cloudflare. A paid captcha-solving service can still pass the check, but each pass costs money. The hostname in the Cloudflare answer is not checked. There is no Content-Security-Policy header today; if one is added it must allow `challenges.cloudflare.com` for scripts, frames and connections. The tokens work 5 minutes and once.

### 2026-12-15 — The limit of 5 emails an hour per IP address is removed

- **Context:** The limit `emailPerIpHour` could be bypassed by changing the IP address, and it punished real Users behind one address (a school, a dormitory, a mobile operator): a few mistakes and everyone there was refused.
- **Decision (owner):** The limiter is removed. The per-email limits (1 per 60 seconds, 5 per hour), the daily cap `EMAIL_DAILY_LIMIT` and the general limit of 120 requests per minute per IP stay.
- **Alternatives:** A lower or a higher per-IP value: it stays bypassable and still hits shared addresses. A bot check on the first registration step (Cloudflare Turnstile) is the planned protection of the Brevo quota (finding F2 of the security report).
- **Consequences:** Until the bot check exists, a script with many emails can use up the daily cap and block new registrations for up to 24 hours (this was already possible with a few IP addresses). Do not release this change before the bot check.

### 2026-12-15 — New questions are mixed with For Review and Unknown in the queue

- **Context:** `For Review` and `Unknown` came before `New`, so with a small question count a User kept getting the same weak questions and rarely saw new ones.
- **Decision:** `For Review`, `Unknown` and `New` are on one level and mixed randomly; `Known` stays last, oldest status date first. `buildQueue` has one priority table with two levels.
- **Alternatives:** `Known` on the same level too: the repeat of learned questions would be as frequent as new ones, and decay would lose its meaning. A fixed share of weak and new questions: a more complex rule and more tests.
- **Consequences:** The sessions are more varied. A weak question is no longer guaranteed to appear first, so with a small count it may stay out of the Session.

### 2026-12-15 — On desktop the footer is as high as the "Log out" block

- **Context:** The footer was lower than the "Log out" block of the side menu, so their top borders did not form one line.
- **Decision (owner):** From 1024px the footer has the height of that block and its texts are centered vertically. Below 1024px the footer does not change.
- **Alternatives:** Making the "Log out" block lower: the button would become too small.
- **Consequences:** The height is set in `AppFooter`; a change of the "Log out" block has to change it too. A Guest's block with two buttons stays higher.

### 2026-12-14 — Contact us is a section that emails the message

- **Context:** The work email stood in the footer and the side menu, and there was no way to write from the application.
- **Decision (owner):** A `/contact` page for logged-in viewers only, with a topic (Support or Feedback) and a message up to 450 characters. `POST /api/contact` sends it through the existing email sender to `tech-remind@ukr.net` with the viewer's email as the reply address; 3 messages an hour from one IP. The address is shown only on that page. This replaces the email in the footer and in the side menu.
- **Alternatives:** Guests too, with their own email field: more spam.
- **Consequences:** Nothing is stored in the database. A Guest sees neither the page nor the address. Each message counts against the Brevo daily limit.

### 2026-12-14 — Profile, History and Analytics do not move with the side menu

- **Context:** Opening or closing the side menu changed both the place and the width of the blocks on these pages.
- **Decision (owner):** From 1024px they share one 900px column centered in the window, so the menu opens in the free space on the left. This replaces following the Topic column of the Dashboard.
- **Alternatives:** The menu over the page; a menu that is always open.
- **Consequences:** `lib/pageColumnClass.ts` holds the column; on narrow windows it still moves to stay clear of the menu.

### 2026-12-14 — The Dashboard suggests no Topics

- **Context:** The "Needs attention" block repeated the Readiness already shown on the Topic cards.
- **Decision (owner):** The block and the choice of suggested Topics are removed on every screen. This replaces the suggested Topics of the older entries.
- **Alternatives:** Hiding the block on phones only.
- **Consequences:** `SuggestedTopics` and `suggestedTopics` are deleted; the API does not change.

### 2026-12-14 — Finish is a button with the word on every screen

- **Context:** Below 1024px Finish was a ✕ icon, which did not read as ending the Session.
- **Decision (owner):** The same "Finish" button on every screen; below 1024px it stays under the question and its answers. This replaces the ✕ of the older entry about Finish.
- **Alternatives:** Keeping the ✕ with a visible caption: two elements for one action.
- **Consequences:** `FinishButton` has one look.

### 2026-12-14 — The Session header shows only the mode

- **Context:** From 600px the header held the mode, the question number and the progress bar together, and they read as one block.
- **Decision (owner):** On every screen the question number and progress bar stand below the header; on phones the mode and the logo in it are larger. Below 600px "Previous" stands on the left above the question; from 600px it stands in the answer actions, to the left of "Skip question".
- **Alternatives:** A divider inside the header: the two parts would still share one bar.
- **Consequences:** `SessionPage` reads two breakpoints (600px and 1024px).

### 2026-12-14 — Authentication and authorization middleware in separate files

- **Context:** `http/auth-middleware.ts` held both "who is calling" and "what the caller may do", and the word `auth` does not tell them apart.
- **Decision (owner):** `http/authentication-middleware.ts` (`createOptionalUser`, `UserLocals`) and `http/authorization-middleware.ts` (`requireUser`, `requireAdmin`). The `auth/` folders and the `/api/auth` routes keep their names. Renamed from `http/auth-middleware.ts` in older entries.
- **Alternatives:** Renaming the `auth/` folders and routes: many files and a change of the API.
- **Consequences:** The file name says which of the two processes it holds. No behaviour changes.

### 2026-12-14 — `Verification code` stored as HMAC with a server secret

- **Context:** A 6-digit code has a million values, so its plain SHA-256 can be reversed at once by anyone who reads the database.
- **Decision (owner):** Store HMAC-SHA-256 of `attemptId:code` keyed with `AUTH_SECRET`, which `render.yaml` already generates. Required in production.
- **Alternatives:** Plain SHA-256 (what was there). Argon2 (slower on every entry, and still guessable without a secret). A new variable (`AUTH_SECRET` was unused).
- **Consequences:** The database alone no longer reveals a code. A changed secret stops the codes already sent (they live 15 minutes).

### 2026-12-14 — Registration: email, then `Verification code`, then password

- **Context:** Security scan finding F1: anyone could set the password of a pending account and the owner's click on the link activated it. The link also allowed login CSRF (F5) and failed sends left `users` rows (F9).
- **Decision (owner):**
  - Three steps on `/register`: email, 6-digit `Verification code`, password. The `users` row is created only at the last step. This replaces the `Verification link` of the "Email verification" decision (2026-11-29) and the accepted pre-hijacking risk. Brevo, the daily cap and the email limit values stay.
  - A code belongs to a `Registration attempt` (random `attemptId`, held by the page), not to the email, so a request by someone else does not invalidate it.
  - Code: 15 minutes, 5 wrong entries, one use.
  - The new routes replace the old ones in the same release. The table `email_verification_tokens` is dropped one release later.
  - Login is unchanged: email and password, no email is sent.
- **Alternatives:** Asking for the password on the page behind the link (smallest fix for F1, keeps unverified accounts). A code on every login (spends the Brevo quota). One valid code per email (a stranger could invalidate the User's code). Not overwriting the stored password (the first to register would win).
- **Consequences:** `Unverified account` and `email_not_verified` disappear for new registrations. Closing the tab means starting again. Not solved here and left for a later step: F2, F3, F4, F6, F7, F8 and the email limiters not counting failed sends. Password reset is planned: [password-reset.md](../features/password-reset.md).

### 2026-12-14 — HSTS header in production

- **Context:** Render redirects `http://` to `https://`, but the first plain request of a visit can be intercepted on a foreign network before the redirect. The API sent no `Strict-Transport-Security` header.
- **Decision:** With `NODE_ENV=production`, `createApp` sets `Strict-Transport-Security: max-age=31536000` on every response, with a few lines of middleware.
- **Alternatives:** The `helmet` package (a new dependency and many other headers that were not asked for). `includeSubDomains` and `preload` (the app has no domain of its own).
- **Consequences:** After one visit over HTTPS a browser refuses plain HTTP for the site for a year. The very first visit is still not covered.

Also keep the "API endpoints" section up to date.

### 2026-12-13 — A hook keeps AI agents inside the folder structure

- **Context:** Written folder rules did not stop files from appearing against them.
- **Decision:** A `PreToolUse` hook on `Write` (`.claude/hooks/folder-structure.mjs`) blocks a new file under `apps/` that needs a new folder, and a new file in the root of `apps/web/src` or `apps/api/src`. The owner creates new folders.
- **Alternatives:** Only a line in the instructions: it can be ignored. A check in `npm run verify`: it reports after the file is written.
- **Consequences:** A new feature starts with the owner creating its folder. The hook does not see files made with shell commands, and it cannot tell whether a file is in the right existing folder.

### 2026-12-13 — Features are combined only in App.tsx

- **Context:** `HomePage.tsx`, `HistoryRoute.tsx`, `AnalyticsRoute.tsx` and `SessionRoot.tsx` combined features from new files in `src/`, against the folder rules of 2026-12-02.
- **Decision:** Their components live in `App.tsx`; `HomePage` is renamed to `HomeRoute` like the other route components. This replaces the file names `HomePage.tsx`, `HistoryRoute.tsx`, `AnalyticsRoute.tsx` and `src/SessionRoot.tsx` in older entries.
- **Alternatives:** A folder `src/app/` for these files: a new folder and rule, while the existing rule already names the place.
- **Consequences:** The root of `src/` stays small. `App.tsx` grows with every page that combines features.

### 2026-12-13 — Missing files get 404 and hashed assets are cached

- **Context:** The SPA fallback answered every non-`/api` GET with `index.html`, so Lighthouse read HTML as `robots.txt` and `llms.txt`. Files under `/assets` were revalidated on every visit.
- **Decision:** A GET for a missing file (the path has an extension or starts with `/.well-known/`) gets 404. Files under `/assets` are sent with `Cache-Control: public, max-age=31536000, immutable`; everything else is revalidated. `robots.txt` allows indexing, `llms.txt` describes the site. No ARD manifest.
- **Alternatives:** Only adding the two files: other missing files would still get HTML. An ARD manifest: there is nothing to publish to agents and the specification is still changing. Redis: it does not speed up file loading and adds a service to run.
- **Consequences:** A client route must not contain a dot. A file under `/assets` must have a content hash in its name, or the browser keeps the old copy for a year.

### 2026-12-10 — An external ping keeps the Render service awake

- **Context:** Render free spins the service down after 15 minutes without inbound traffic, and the next visitor waits up to a minute. Users and recruiters opening the demo should not wait. The budget is zero.
- **Decision:** A cron-job.org job sends `GET /api/version` every 10 minutes. The endpoint does not touch the database, so Neon still scales to zero and spends no CU-hours. TechRemind stays the only free web service on Render: running all month uses at most 744 of the 750 free instance hours (31 × 24).
- **Alternatives:** Pinging an endpoint that queries the database: Neon would never sleep and would need about 186 CU-hours a month (744 × 0.25) against the 100 of the free plan. Render Starter ($7/month): not zero cost. Moving to an Oracle Cloud Always Free VM with DuckDNS and Caddy: no sleep, same code, but a card is required, the free VM can be reclaimed when idle and the server has to be maintained; kept as the fallback. Rewriting the API for Cloudflare Workers: a new backend, and PBKDF2 within the free CPU limit is weaker than Argon2id.
- **Consequences:** No cold start for visitors, except when Render restarts the free service on its own. A second free web service on Render would share the 750 hours and suspend both before the month ends; then the ping must run only in the daytime. The ping interval must stay under 15 minutes.

### 2026-12-04 — The footer stays at the bottom below 1024px

- **Context:** On phones and tablets the footer scrolled with the page.
- **Decision:** Below 1024px the footer is sticky at the bottom; the Dashboard session bar sticks right above it.
- **Alternatives:** Hiding the footer on small screens: not chosen.
- **Consequences:** Less height for content on short screens.

### 2026-12-04 — Headers stay at the top on every screen

- **Context:** On phones and tablets the header scrolled away with the page.
- **Decision:** The application header and the Session header are sticky at every width; the side menu and the desktop setup panel stick below the application header.
- **Alternatives:** A phone screen of fixed height with only the content scrolling: it fights the browser address bar.
- **Consequences:** Less height for content on short screens.

### 2026-12-04 — The History list scrolls by itself on large screens

- **Context:** With many Sessions the whole page scrolled, so the header left the screen and the side menu ended above the bottom.
- **Decision:** From 1024px wide and 700px high the History page takes the screen height and only the list of Sessions scrolls, as the Topic list does on the Dashboard.
- **Alternatives:** A sticky header and menu with a scrolling page: the page would still have its own scrollbar.
- **Consequences:** The title and Clear history stay in view; short and narrow screens scroll as before.

### 2026-12-04 — The Self-Check ratings say that they lead on

- **Context:** With several buttons on the screen it was not clear how to move to the next question.
- **Decision:** The heading above the ratings is "Rate yourself to continue", and all three ratings have a 10% background and a thin border in their own colour. Choosing a rating still moves on at once.
- **Alternatives:** A Next question button after the rating: one more click on every question. A green Known only: it would look like the recommended answer.

### 2026-12-04 — The desktop Session screen is wider

- **Context:** On a desktop the header was small and crowded, the question column narrow and the sides empty.
- **Decision:** From 1024px the column is 960px, the mode name and logo are bigger, and the question number and progress bar stand above the Topic and question, without a frame, with more space before the answer actions. Finish stays a button with the word, moved to the right corner of the header, apart from the language switch.
- **Alternatives:** A close icon at the left of the header, or a large ✕ under the answers: not chosen.

### 2026-12-03 — Finish is below the question on phones and tablets

- **Context:** Next to the language switch, a User could end the Session while only changing the language.
- **Decision:** Below 1024px the Finish button is a ✕ under the question and its answers; from 1024px it stays in the header with the word. `hooks/useMediaQuery.ts` renders it in one place only. This replaces "Finish is a ✕ icon on phones".
- **Alternatives:** Pinned to the bottom of the screen: it would cover long answers. Two buttons hidden by CSS: the same button twice in the page.
- **Consequences:** After a long answer the button is reached by scrolling.

### 2026-12-03 — Self-Check ratings come after Show answer

- **Context:** The ratings, Skip and Show answer stood close to each other, with the ratings first.
- **Decision:** The order is: reference answer (when revealed), Skip and Show answer, ratings. Next, shown after a rating, stays below them. The blocks have more space between them. This differs from the design.
- **Alternatives:** The order of the design, ratings first: replaced.

### 2026-12-03 — Finish is a ✕ icon on phones

- **Context:** On a 360px screen the language switch and the Finish button wrapped to a second row of the Session header.
- **Decision:** Below 600px the button shows a ✕ icon; its name stays for screen readers. From 600px it shows the word.
- **Alternatives:** A smaller switch and button without the logo: still tight at 320px. The switch under the progress bar: a taller header.

### 2026-12-03 — The Analytics page is for Admins only

- **Context:** The design has an Analytics page and menu item for the Admin, with an "Example data" label and the hint "Accounts with role user".
- **Decision:** `/analytics` (`features/analytics/`, put into the shell by `AnalyticsRoute.tsx`) and its menu item are shown to Admins only; others are sent to the Dashboard. The server checks the role as well. The "Example data" label is left out, and the hint says which accounts are really counted. The bars are relative to the most popular Topic.
- **Alternatives:** Showing the page to a User with an error message: a page they can never use.

### 2026-12-03 — Admin statistics are built

- **Context:** The design has an Analytics page for the Admin; it was planned for after the MVP.
- **Decision:** `GET /api/admin/stats` counts from the existing tables, no migration. Verified accounts with role `user` are counted; the account of `SEED_USER_EMAIL` is left out. A new error code `forbidden` (403) is returned to a logged-in account that is not an Admin.
- **Alternatives:** Counting the seeded test user: it would raise every number by one. Storing totals: not needed at this size.

### 2026-12-03 — The side menu stays open between pages

- **Context:** Choosing a section in the side menu closed the menu.
- **Decision:** The open state lives in the Auth context, above the routes. Choosing a page keeps the menu open, except below 600px, where the menu covers the page and closes.
- **Alternatives:** One shared layout route holding the menu: a larger change of the routes. Remembering the state in the browser storage: not needed.

### 2026-12-03 — The History page saves and shows finished Sessions

- **Context:** The history endpoints existed; the web app had no page and did not send finished Sessions.
- **Decision:** `features/session/HistorySaver.tsx` sends a finished Session of a logged-in account once. `/history` (`features/history/`) is for every logged-in account, Admins included. Clear history has no confirmation, as in the design.
- **Alternatives:** A message or a retry when saving fails: not built. A confirmation before clearing: not in the design.
- **Consequences:** A Session whose save failed is missing from the history without a notice. A click on Clear history cannot be undone.

### 2026-12-03 — The Topic list scrolls by itself on large screens

- **Context:** There can be many Topics, and a scrollbar of the whole page made it jump when the side menu opened.
- **Decision:** From 1024px wide and 700px high the Dashboard takes the screen height and only the Topic list scrolls, with a reserved scrollbar gutter.
- **Alternatives:** Scrolling the whole content column: not chosen. A gutter on the whole page: the list would still not scroll by itself.
- **Consequences:** The title, the mode and the setup panel stay in view; short and narrow screens scroll as before.

### 2026-12-03 — Side menu closed by default at every width

- **Context:** From 1024px the menu was pinned and the avatar led to the profile, so a User could not hide it.
- **Decision:** The menu is closed when a page opens and the avatar opens and closes it on all pages and widths. This replaces the pinned menu from 1024px.
- **Alternatives:** Open by default on wide screens: not chosen. Pinned: it cannot be hidden.
- **Consequences:** More room for the content; opening another page takes one more click.

### 2026-12-03 — Automatic fixes before a commit

- **Context:** Prettier alone only fixes when somebody runs it and does not split long class strings.
- **Decision:** husky runs lint-staged before a commit: ESLint with `--fix` and Prettier on the staged files. `eslint-plugin-better-tailwindcss` in `apps/web` wraps long class strings and removes duplicate classes and spare spaces. `npm run format` does the same for the whole project. Line endings are LF everywhere (`.gitattributes`).
- **Alternatives:** A hook without the plugin: long class lists stay manual. Class sorting rules of the plugin: not enabled, they would reorder every class list.
- **Consequences:** Staged files are fixed on commit; `git commit --no-verify` skips the hook, CI still checks. The minimum Node.js version is 22.22.1, which lint-staged requires. The sentence below about splitting class lists by hand is replaced by this.


### 2026-12-03 — One side panel in a grid shell

- **Context:** The design has a Profile page and the same side menu on every page; fixed widths differed between pages.
- **Decision:** `AccountShell` is a CSS grid with a menu column and a content column, used by the Dashboard and the pages of the account. The menu width is defined once (`--side-panel`) and follows the screen. When it opens or closes, the columns change at once and only the panel slides.
- **Alternatives:** Widths set on each page: they drift apart. Animating the column width: a scrollbar flashed during the animation.
- **Consequences:** The content jumps to its new width while the panel slides.

### 2026-12-03 — Prettier for code formatting

- **Context:** ESLint checks no formatting, so lines grew to hundreds of characters and the style differed between files.
- **Decision:** Prettier (exact version, dev dependency of the root) with `printWidth: 80` and single quotes. `npm run format` writes, `npm run format:check` is the first step of `npm run verify`, so CI runs it too. Markdown, JSON, YAML, HTML, data and migrations are not formatted.
- **Alternatives:** ESLint stylistic rules: they report more than they fix. A Tailwind class sorting plugin: another dependency, not added.
- **Consequences:** One style without manual work. Prettier does not split long strings, so long Tailwind class lists are split by hand and joined with `classes` of `apps/web/src/lib/classes.ts`.

### 2026-12-03 — Training history is built

- **Context:** The design draft has a History page; it was planned outside the MVP.
- **Decision:** Table `training_sessions` and `/api/training-sessions` (save, list, delete one, clear). The client sends the counts of its finished Session. Rows older than 30 days are deleted on save and read.
- **Alternatives:** Storing every answer and counting on the server (more data and requests for the same page); a scheduled cleanup (Render free sleeps).
- **Consequences:** A User could send counts that do not match a real Session, but only into their own history. Deleting one entry comes from the design draft.

### 2026-12-03 — Rating without revealing, language switch in a Session

- **Context:** In testing, waiting for "Show answer" before rating was an unnecessary step, and the language could not be changed during a Session.
- **Decision:** In Self-Check the ratings are shown together with the question; "Show answer" stays optional. The Session header and the Session Result page get the language switch.
- **Alternatives:** Ratings only after revealing (the previous requirement).
- **Consequences:** A User can mark a Question `Known` without having checked the reference answer. The design draft has no language switch in the header.

### 2026-12-02 — The running Session lives in the session feature

- **Context:** The Dashboard starts a Session, and the Session and Session Result pages read it. It must outlive the change of page, features may not import each other, and the server stores no Sessions.
- **Decision:** The state is in `features/session/` (a pure reducer, a context and its provider). `src/SessionRoot.tsx` puts the provider around the routes and passes it who is logged in. The Dashboard does not know about it: `HomePage` will give it a function to start.
- **Alternatives:** The state in the shared `hooks/` folder, read by the Dashboard directly — fewer connections, but the logic of one feature would sit in a shared folder. State inside a page — lost when the page changes. `localStorage` — would survive a reload, which the requirements do not ask for, and a Session could outlive a logout.
- **Consequences:** Everything about training is in one folder. A reload loses the running Session (statuses already saved stay saved). The Session of a User who logged out is not shown to the next viewer.

### 2026-12-02 — The side menu and the logout belong to the auth feature

- **Context:** Log out is part of the MVP, but a User had no way to do it and nothing showed who was logged in; a Guest on a phone had no way to reach Create account from the Dashboard. The design has a side menu for both, with a user name and the pages Profile, History and Analytics.
- **Decision:** The header and the menu are `features/auth/AccountShell.tsx`, which `HomePage` puts around the Dashboard. The User is forgotten only after `POST /api/auth/logout` succeeds, and the Dashboard then loads the Topics again. The menu shows the email instead of a name and lists only the pages that exist.
- **Alternatives:** Only a Log out button in the header — not in the design and would be replaced later. Keeping the header in the Dashboard — it would have to import the auth feature, which the folder rules forbid. Forgetting the User at once on a click — the screen would show a Guest while the login cookie is still valid, which is unsafe on a shared computer. A name field for the User — a new column and a new registration field that the requirements do not ask for.
- **Consequences:** A new page gets the header and the menu by being put inside `AccountShell`, and gets its menu entry there. The open menu narrows the page, so layouts inside it must follow the width of their container, not of the window. A failed logout leaves the User logged in with an error message.

### 2026-12-02 — The esbuild audit warnings of drizzle-kit are accepted

- **Context:** `npm audit` reports 4 moderate warnings that are one problem, [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) in `esbuild` up to 0.24.2: while the dev server of esbuild itself (`serve`) runs, any website can read its answers. The chain is `drizzle-kit` 0.31.11 → `@esbuild-kit/esm-loader` (deprecated, merged into `tsx`) → `@esbuild-kit/core-utils` → `esbuild` 0.18.20.
- **Decision:** Keep the warnings. `drizzle-kit` is a development dependency and does not reach production, no file of it refers to `@esbuild-kit`, and `core-utils` only calls `transform` and `transformSync`, never `serve`. Look at it again when `drizzle-kit` 1.0 is stable (1.0.0-rc.6 declares no dependencies).
- **Alternatives:** `npm audit fix --force` installs `drizzle-kit` 0.18.1, a step back that breaks the migrations. `overrides` for `esbuild` — npm did not apply it to the existing lockfile (`npm ls` reported `invalid`). A new lockfile — updates many packages for a problem that does not affect this project. A release candidate of `drizzle-kit` — not stable.
- **Consequences:** `npm audit` shows 4 moderate warnings; `npm audit --omit=dev` shows none.

### 2026-12-02 — In development the frontend waits for the API; gateway errors mean an unreachable server

- **Context:** The API applies migrations and the seed before it listens, while `npm run dev` started Vite at the same time and opened the browser at once. The first requests reached no server, the Vite proxy answered 502 with an empty body, and the Dashboard said "Something went wrong". Production is not affected: one process serves the page and the API.
- **Decision:** (1) New dev dependency `wait-on`: `npm run dev` starts the frontend only after `/api/version` answers. The address is in `wait-on.config.cjs`, so `API_PORT` still works. No timeout: a developer who fixes a failing API does not have to start again. (2) In `apps/web` a 502, 503 or 504 without an error code of the API is `network_error` ("Cannot reach the server"); an error code sent by the API wins.
- **Alternatives:** Our own waiting script — code to maintain for what a package does. Migrations as a separate step (12-factor, Render pre-deploy) — pre-deploy needs a paid Render plan, and the start order stays unguaranteed. Vite in middleware mode inside Express — one process, but a large change of the start and of the proxy decision. Repeating requests in the browser — changes the behaviour of the application.
- **Consequences:** The browser opens a few seconds later. `npm run dev -w apps/web` does not wait.

### 2026-12-02 — Difficulty Presets are shares of the available Questions, as in the design

- **Context:** The glossary and the requirements had fixed limits (`Easy` up to 20, `Medium` 21 to 50, `Hard` from 51); the design has shares. The seed has 25 Questions, so with fixed limits `Hard` could never be chosen.
- **Decision:** `Easy` 25%, `Medium` 50%, `Hard` 75%, `All` 100% of the available Questions, as in the design. Glossary and requirements are updated. This closes the open item of "2026-12-01 — The design source is the exported design folder".
- **Alternatives:** Keep the fixed limits — differs from the design, and with the current content most presets are disabled.
- **Consequences:** `All` is a new preset. The same preset means a different number of Questions for a different selection of Topics.

### 2026-12-02 — The PR description is written once, the title is only checked

- **Context:** The workflow replaced an invalid title with the first commit message and rewrote its block of the description on every edit and push, so edits made by hand were lost, and the block was only a list of commit subjects.
- **Decision:** `.github/workflows/pr.yml` writes into the description only when the PR is opened and only into empty sections: Summary from the decision log entries added by the branch, Changes from commit subjects and bodies grouped by scope. The title is checked and never changed. No AI. This replaces "2026-11-27 — PR title and description are generated".
- **Alternatives:** An AI in the workflow — the owner does not want it in the repository. No automatic text at all — the owner wants a description without typing it.
- **Consequences:** The description is as good as the commit bodies and the decision entries. Commits pushed after the opening are not added to it. The job keeps the name `title-and-description`.

### 2026-12-02 — Auth screens: what is shown when something fails on the way

- **Context:** The plan of 2026-11-29 showed "This link no longer works" for a network error on `/verify-email`, and the "Check your email" block after a failed registration email. Both texts would be untrue.
- **Decision:** On `/verify-email` only a link that cannot be used shows "This link no longer works"; no connection, a server error or a rate limit shows its own message and "Try again" with the same token. After `502 email_send_failed` on `/register` the form stays with the error and the Resend button; the "Check your email" block is not shown.
- **Alternatives:** Keep the earlier plan — fewer states, but a person may order a new email although the link is fine, or look for an email that was never sent.
- **Consequences:** One more state on the verify page, which the design does not have. The token stays in memory until the page is left.

### 2026-12-02 — Frontend folders: by feature, with three rules

- **Context:** "Folders by feature" was decided on 2026-11-29 without rules for where a file goes. The owner asked for a structure that can be explained and checked.
- **Decision:** Keep folders by feature and add three rules: (1) code needed by one feature lives in that feature's folder; (2) code needed by two or more features moves to `components/`, `hooks/` or `lib/`; (3) imports go one way: shared folders never import from `features/`, and a feature never imports from another feature. ESLint checks rule 3. The Resend button therefore lives in `features/auth/` (this replaces "shared from the start" in [frontend.md](frontend.md)).
- **Alternatives:** Folders by the role of a file (`pages/`, `components/`, `hooks/`) — easier at first, but `components/` grows into a mix of everything, and more features are planned in `docs/features/`. Atomic Design — made for design systems with many component variants; the owner may try it later as an exercise. BEM — a naming method for CSS classes, of little use with Tailwind utility classes.
- **Consequences:** A new feature folder must be added to the `features` list in `apps/web/eslint.config.js`. Still open: (a) the Auth context and the Session context are planned inside their features, but other features need them, so by rules 2 and 3 they must move to a shared place (decide when the Auth context is written); (b) `PasswordField` and `TextField` are in `components/` although only the auth screens use them so far (generic form parts without feature knowledge).

### 2026-12-02 — Web tooling for the auth screens: Vite proxy and type-only imports

- **Context:** The string form of the Vite proxy sets `changeOrigin: true`, which rewrites the `Host` header, so the API Origin check would refuse every POST, PUT and DELETE in development with 403 `forbidden_origin`. "Types are shared with `import type`" (2026-11-29) said ESLint should enforce it.
- **Decision:** The proxy uses the object form with `changeOrigin: false`. ESLint forbids value imports from `apps/api` in `apps/web` and allows `import type`. The web type check resolves the types of `router.ts` and `schemas.ts` directly, so no separate type file is added in the API.
- **Alternatives:** Allowing the Vite origin in the API Origin check — weakens a security check for a development problem. An `auth/api-types.ts` file in the API — not needed.
- **Consequences:** The proxy fix is not yet proven with running servers; an end-to-end test is planned.

### 2026-12-01 — The design source is the exported design folder

- **Context:** `docs/design.md` was a draft with colours estimated by eye, and it differs from the real design (for example the main button is blue, not green).
- **Decision:** Screens, colours, sizes and texts are taken from the exported design (`*.dc.html` files in the folder `TechRemind — Topics Dashboard-project` next to the repository). `docs/design.md` is not used. Where the design differs from the documents, the documents are adapted after the owner confirms each case.
- **Alternatives:** Keeping `docs/design.md` as the source — it would have to be kept in step with the design by hand.
- **Consequences:** The design is not in the repository, so it is not versioned and CI and other people cannot see it. Still open: the Difficulty Preset values (the design differs from the glossary), the app navigation, and the screens of features that are not in the MVP (History, Analytics).

### 2026-11-29 — Review of the email verification backend: log sanitization, strict NODE_ENV, 413, limiter counting

- **Context:** The reviewer found that the error log could contain secrets (drizzle-orm's `DrizzleQueryError` puts the SQL and the query parameters, for example a password hash, a token hash or an email, into its message and stack), that a mistyped `NODE_ENV` would silently switch off the production rules, that an oversized body gave 400 instead of 413, and that a failed send used up the email limits so the User could not click "Resend email" at once. The owner approved the changes below.
- **Decision:**
  1. **Log sanitization.** One function `logError(label, error)` (`http/safe-error-log.ts`) is the only way an unexpected error is logged: class name, SQL text without parameters, the pg `code`, `constraint`, `table`, `column`, the message of a non-query error, the cause (3 levels) and the stack frames. Never `params`, the message of a query error, pg `detail` or other properties. Used by the error middleware, the start block of `server.ts`, `db/migrate-cli.ts`, `db/seed-cli.ts` and the pool error handler.
  2. **Strict `NODE_ENV`:** `development | test | production`, default `development`; any other value is a validation error (the server does not start). `createEmailSender` gets `isProduction` and throws in production without `BREVO_API_KEY` and `EMAIL_FROM`, so production never falls back to the log-only sender (which would write Verification links to the log).
  3. **413 `payload_too_large`:** a JSON body over the limit of `express.json()` (100 kB) gives 413 with the new error code `payload_too_large` (other body-parser errors stay 400 `validation_error`).
  4. **Limiters:** a request to register or resend that ends with 502 `email_send_failed` or 503 `email_daily_limit_reached` is not counted by the three email limiters (60 seconds per email, 5 per hour per email, 5 per hour per IP). 409 and the other outcomes stay counted; a request refused by a limiter (429) stays uncounted; the login limiters are unchanged. Implemented by reading the response status in `requestWasSuccessful` (`auth/limiters.ts`), without a mark in the handlers.
- **Alternatives:** Logging the whole error with a redaction list of known secrets (a new secret would leak by default; whitelisting what is written is safer). A flag on `res.locals` set by the handlers for the 502/503 case (more coupling; the status already says it). Counting 502 and 503 but with a shorter cooldown (the User still waits). Keeping `NODE_ENV` free text (a typo disables production rules).
- **Consequences:** Less detail in the log for query errors (the SQL without parameters and the pg code are usually enough; to see the values reproduce the query in a local database). A User whose send fails can retry at once, so a broken provider could be called more often by one client; the daily cap (`EMAIL_DAILY_LIMIT`) and the general limit of 120 requests per minute per IP still bound the total. Unit tests of repositories use a recording fake and do not prove behaviour on real PostgreSQL; that stays on the deploy checklist (Neon integration tests, see "Deploy checklist" in [backend.md](backend.md)).

### 2026-11-29 — Server wiring: `createApp`, auth router built at start, test helpers

- **Context:** Implementing the auth endpoints needs a database, but importing `app` in tests must never open a connection, and the running server needs the limiters, the Origin check and the error middleware in the right order.
- **Decision:**
  - `server.ts` exports `createApp(options)`: it builds the Express app in a fixed order (trust proxy 1, general limiter, Origin check, JSON body, `GET /api/version`, the auth router if given, JSON 404 for unknown `/api` routes, the frontend if given, the error middleware). `export const app = createApp()` has no database routes, so tests import it safely. The `import.meta.main` block creates the pool, runs migrations and the seed, builds the repositories, services and `createAuthRouter(...)`, runs the start cleanup (`cleanupOldTokens()` and expired `auth_sessions`, failures are logged and do not stop the start) and then listens on `createApp({ authRouter, webDist, isProduction })`. Without `DATABASE_URL` (development only) there are no auth routes.
  - Dependencies are injected (repository, `EmailSender`, `PasswordHasher`, clock) so tests use in-memory fakes. The test helpers are in `src/test-support/` and are excluded from the build in `tsconfig.build.json`.
  - The cookie is read by hand (`auth/session-cookie.ts`), no `cookie-parser`. The session lookup lives in the auth service; `http/auth-middleware.ts` is not created yet because only `/api/auth/me` and `/api/auth/logout` read the cookie. It will be extracted when `topics`, `sessions` and `progress` need `requireUser`.
  - `verify-email` reads and checks the link first, then runs ONE transaction: claim the token (atomic `update ... where used_at is null`), set `emailVerifiedAt` if empty, insert the `auth_sessions` row. A parallel second request loses the claim and gets 400 `invalid_or_expired_link`. A newer email sent between the check and the claim (milliseconds) is not detected; accepted.
  - Register and resend check the daily cap first, before any account lookup. A request refused by a limiter (429) is not counted again; 409 stays counted. (Changed later the same day, see the review entry above: 502 and 503 are no longer counted by the email limiters.)
- **Alternatives:** Mounting the routers into the exported `app` after start (the error middleware would come before them). A lazy router that connects to the database on the first request (hidden connection, harder tests). Putting test helpers next to the tests as `*.test.ts` (Vitest would run them as empty test files).
- **Consequences:** The running server instance is not the exported `app` object (it is a second `createApp` call), which is fine because tests use `app` or their own `createApp`. Every route of a later feature is added to `createApp` through an optional router in `AppOptions`.

### 2026-11-29 — Email verification: Brevo HTTP API, one-use links, email and login limits

- **Context:** `docs/requirements.md` now requires email verification: registration sends a `Verification link` (valid 24 hours, one use, only the latest email works) and does not log in; the link logs the User in; an `Unverified account` cannot log in; registering again with an unverified email replaces the password and sends a new email; limits on emails (60 seconds, 5 per hour per email and per IP) and on login (5 failed, 3 "email is not verified" per 15 minutes per email and IP). The owner has no own domain and no money. Render free allows HTTPS out, SMTP ports are blocked there as far as we know. Status (branch `feat/email-verification-api`): the backend is implemented (migration `0002`, email module, `domain/` rules, token repository and service, the limiters, the auth endpoints, the seed rule, config); the frontend is not done; the deliverability test and the confirmation of the Brevo limit are still open.
- **Decision:** (all points below are decided by the owner; the points that are still open are listed under Consequences)
  1. **Provider:** Brevo transactional email over its HTTP API (`POST https://api.brevo.com/v3/smtp/email`), called with plain `fetch` and a timeout. No new dependency. Sender `tech-remind@ukr.net`, a mailbox of the owner. The owner has registered the Brevo account and Brevo accepted the sender. Free plan: about 300 emails per day (the real number is not yet confirmed on the Brevo site). The Brevo API details are from knowledge and must be checked against the current Brevo documentation during implementation.
  2. **Data:** `users.emailVerifiedAt` (nullable); new table `email_verification_tokens` (`id` = SHA-256 hash of the token, `userId`, `createdAt` = sent time, `expiresAt` = `createdAt` + 24 h, `usedAt`). The token is never stored. A link is valid if it is not used, `now < expiresAt` and it is the latest row of that User, so a new email invalidates the older ones. Failed sends delete their row. Rows older than 2 days are deleted on start and on create. Seeded accounts get `emailVerifiedAt` from the seed (also existing ones with an empty value). A **new migration** is needed in any case (migrations `0000` and `0001` are on `origin/develop`, not on `master`, and stay unchanged; whether they are already applied in the owner's Neon is not confirmed and does not change the plan).
  3. **API:** `POST /api/auth/register` no longer logs in and sets no cookie: `201 { status: 'verification_email_sent' }` (same answer for a new and for an existing unverified account; a verified email gives 409 `email_taken`). `POST /api/auth/verify-email` `{ token }` (a POST so that mail scanners cannot use up the token) marks the link used, sets `emailVerifiedAt`, creates the `auth_sessions` row, sets the cookie, in one transaction: `200 { user }`, else 400 `invalid_or_expired_link`. `POST /api/auth/resend-verification` `{ email, language }` gives `204` for an existing unverified, an unknown and a verified email alike, and sends only for the first. Login with the correct password for an unverified account: 403 `email_not_verified`; with a wrong password: 401 `invalid_credentials`. New error codes: `email_not_verified` (403), `invalid_or_expired_link` (400), `email_send_failed` (502), `email_daily_limit_reached` (503, the daily cap).
  4. **Limits** (`express-rate-limit`, in memory, values in `config/rate-limits.ts`): login `loginFailed` 5 per 15 minutes (counts `invalid_credentials` and `email_not_verified`) and `loginNotVerified` 3 per 15 minutes, both keyed IP + email; for register and resend together (shared limiter instances) `emailPerEmailCooldown` 1 per 60 seconds and `emailPerEmailHour` 5 per hour keyed by email, `emailPerIpHour` 5 per hour keyed by IP. They count requests, not only sent emails, because the answer for an unknown or verified email must be the same ("too many attempts" must not show that an email has an unverified account); this is the reason they are in memory and not derived from the token table (which exists only for real accounts). The old registration limit (10 per hour per IP) is removed. The limit values are constants in the one file `config/rate-limits.ts`, **not environment variables**; the only environment variable for limits is `EMAIL_DAILY_LIMIT`. So the cap is configurable and the limit values are fixed (the requirements say the same). **Exception (review, 2026-11-29):** a request that ends with 502 `email_send_failed` or 503 `email_daily_limit_reached` is not counted by the three email limiters, because no email was sent and the User must be able to click "Resend email" at once.
  5. **Daily cap (option C):** `EMAIL_DAILY_LIMIT` (default 250, below the Brevo limit of about 300) is compared with the number of token rows created in the last 24 hours (persists across restarts, no new table); at the cap the answer is 503 `email_daily_limit_reached` ("we cannot send emails right now, try again later"), and nothing is changed or sent. Not chosen: A (no cap) and B (in-memory counter), described in [backend.md](backend.md).
  6. **Reset of login counters after verification (option B):** after a successful verification, reset `loginFailed` and `loginNotVerified` for the key IP + email of the verification request (the store can reset only an exact key, and the key contains the IP, so counters of other IPs expire after at most 15 minutes). Not chosen: no reset; own store that deletes by email (more code for a rare case).
  7. **Email module** `email/`: an `EmailSender` function injected into the service (Brevo sender, log-only sender, fake in tests) and pure templates for `uk` and `en`. The language is a required field `language` (`'uk'` or `'en'`) in the register and resend bodies: the interface language at the moment of the request. The link is `${APP_BASE_URL}/verify-email?token=...`, a route of the SPA; `APP_BASE_URL` is never taken from the `Host` header. Sending fails: 502 `email_send_failed`, the account stays, the User uses Resend; the failed row is deleted so the previous link keeps working. Development without `BREVO_API_KEY`: the link is written to the log and nothing is sent. Production: `BREVO_API_KEY`, `EMAIL_FROM` and `APP_BASE_URL` are required, the server exits with code 1 without them (like `DATABASE_URL`). Variables: `BREVO_API_KEY` (secret), `EMAIL_FROM`, `EMAIL_FROM_NAME`, `APP_BASE_URL`, `EMAIL_DAILY_LIMIT`.
  8. **Frontend:** route `/verify-email` (calls the API once, removes the token from the URL, logs the User in or shows the error with a Resend form); `/register` shows the "check your email" block with Resend and a 60-second countdown; the login error `email_not_verified` has a Resend button. Details in [frontend.md](frontend.md).
- **What this changes in earlier decisions:**
  - *Authentication (2026-11-28):* register no longer creates a session (the cookie is issued by `verify-email` and by login); the registration limit "10 per hour per IP" is replaced by the shared email limits above; the login limit "5 failed attempts per 15 minutes" now also counts `email_not_verified`, and there is a second limit of 3 `email_not_verified` per 15 minutes; "the same error for a wrong email or password" also holds for an unverified account with a wrong password.
  - *Step 5.5 review (2026-11-29):* "Only `401 invalid_credentials` counts as a failed attempt" becomes "`401 invalid_credentials` and `403 email_not_verified` count"; the register entry in `config/rate-limits.ts` is replaced by the email limiters; `auth_sessions` rows are issued by login and `verify-email`, not by register.
  - *Error format:* four new codes (list above) and the statuses 403 (email not verified), 502, 503.
  - *Seed:* the rule "does not verify existing accounts" has one exception: it sets an empty `emailVerifiedAt` of a seeded account.
  - *Database layer / production config:* the production start also requires the Brevo variables.
- **Alternatives:**
  - Email provider (not chosen, kept as fallbacks if the deliverability test fails): a free `.pp.ua` domain with Resend (deliverable, but a domain has to be set up and may be unstable); the SMTP server of `ukr.net` through `nodemailer` (needs a new dependency and the SMTP port may be blocked on Render free); EmailJS (made for the browser, the token would be public); Resend without a domain (delivers only to the owner's own address, so useless for Users).
  - Single token row per User (upsert): simpler invalidation, but no history for the daily count; many rows with an "is latest" check keeps the history.
  - Per-email limits from the token table: they would not work for unknown emails and would show which emails are registered.
  - Verification link as a GET endpoint: mail scanners and link previews would use up the token; the SPA page plus POST avoids it.
  - Sending the email in the background and answering at once: the requirements need an error when sending fails.
  - Option A (no cap) and B (memory counter) for the daily limit, see point 5.
  - Limit values as environment variables (like the decay periods): one more setting per value that can be wrong on Render; the values are a security setting, not something to tune per deploy.
- **Consequences:**
  - **Still open (owner):** (1) the deliverability test; (2) confirming the real Brevo free daily limit (about 300) and whether the account needs a review before it can send; (3) whether migrations `0000` and `0001` are applied in the owner's Neon (no effect on the plan).
  - **Deliverability risk (most important):** the email is sent from Brevo's servers with an `@ukr.net` From address, so SPF and DKIM do not align with `ukr.net`; Gmail may put the email into spam or reject it. Brevo accepted the sender, but it may still review a new account. It must be tested on 2 to 3 real mailboxes (Gmail, `ukr.net`, another) after the setup, and the result recorded here. The email text asks the User to check the Spam folder. If the test fails, the fallbacks above are considered with the owner.
  - The app stays under the Brevo limit through the per-email and per-IP limits and the daily cap (option C). An attacker with many IP addresses can use up the cap and block new registrations for up to 24 hours.
  - Limits are fixed windows in memory: they reset on restart or deploy, and at a window boundary up to twice the limit can pass.
  - Accepted from the requirements: someone can register another person's email with their own password; if that person clicks the link they are logged in to an account whose password the other person knows (pre-hijacking). The app has no personal data except the email and progress, and password reset is out of scope.
  - Accepted small leaks: `409 email_taken` shows verified emails; during a provider failure resend answers 502 only for an existing unverified account, and when the cap is reached it answers 503 for every address (the cap is checked first); resend is faster for an unknown email.
  - The first registration needs two clicks more (email, link); end-to-end tests cannot read the link without a test mechanism (none is added).
  - Requirements wording (the analyst edits `docs/requirements.md`, not the architect): the email limits count requests, the cap is configurable, the limit values are fixed; the counters are reset "for the same email and IP address".
  - Code items are in "To do: email verification" in [backend.md](backend.md).

### 2026-11-29 — Step 5.5 review: ids, retired content, production config, limits, cookie name

- **Context:** The review of the Step 5.5 design found gaps. The owner accepted all recommendations (option A in each case). Nothing here is implemented yet; the code items are in the list "To do in Step 6" in [backend.md](backend.md).
- **Decision:**
  1. **Progress and Sessions use the question `id` (uuid).** Session items carry `id` and, for public questions, also `slug` (extra field). The route is `PUT /api/progress/:questionId`; the response is `{ questionId, status, statusUpdatedAt }`. Later (Collections feature) `POST /api/sessions` will also accept a collection reference. `POST /api/sessions` returns `mode` per item (needed by the mixed mode feature), not only at the top.
  2. **A public question may have an owner.** The check `questions_public_has_no_owner_check` is dropped (`docs/features/public-question-requests.md` expects a public question with an author). The migration is not released yet, so the first migration is changed, not a new one added.
  3. **Retired content.** `topics` and `questions` get `retiredAt` (nullable timestamptz). The seed sets it for items that are missing from `seed.json` and clears it when they reappear. Public queries (Topics, `questionCount`, `reviewedCount`, `readinessPercent`, Sessions) filter `retiredAt is null`. Progress rows are kept. This replaces the rule "a removed question stays untouched" from the earlier Seed decision.
  4. **Production needs the database.** With `NODE_ENV=production`, `DATABASE_URL` is required and the server does not start without it (exit code 1). `NODE_ENV=production` is set explicitly in `render.yaml`. Without `DATABASE_URL` in development the server still starts without the database.
  5. **Limits and bounds.** A general per-IP `express-rate-limit` on all of `/api`: 120 requests per minute (429 `too_many_requests`). All rate-limit values live in one file, `config/rate-limits.ts` (general, sessions 60 per minute, login, register). Zod bounds: `topicSlugs` unique, 1 to 20 items (each slug at most 100 characters); `count` an integer within `1..available` and at most 500; `email` at most 254 characters. **Security headers (`helmet`) are NOT decided.** It is a new dependency and needs the owner's separate approval (open question).
  6. **Cookie name:** `__Host-auth` in production and `auth` in development and tests. `session` is not used, to avoid a clash with the glossary term Session. This replaces `__Host-session` / `session` in the "Cookie name and Origin check" decision.
- **Documentation fixes (no owner decision needed):**
  - Login rate-limit key: `ip + trimmed lowercase email`, built after body parsing and validation (the IP part uses the `ipKeyGenerator` helper of `express-rate-limit` v8, so IPv6 is handled). Only `401 invalid_credentials` counts as a failed attempt; successful logins are skipped. (Changed on 2026-11-29 by the email verification decision: `403 email_not_verified` counts too.)
  - The expiry of an `auth_sessions` row is extended at most once per day. Login and register always issue a new token.
  - When the email is unknown, login still verifies the password against a dummy Argon2 hash, so the response time does not reveal which emails exist.
  - The error code `too_many_requests` is added to the error code list (see the Error format decision).
  - `roundPercent` and `readinessPercent` use integer half-up arithmetic (no floating point); a Topic with 0 questions gives 0 and never divides by zero.
  - Unknown `/api` routes return JSON 404 `not_found`; a malformed JSON body returns 400 `validation_error`.
- **Alternatives:** Keeping `slug` in the progress route — private questions have no slug. Keeping the ownership check — blocks the planned public-question requests. Leaving removed questions untouched — they would stay in Sessions and Readiness forever; deleting them would lose progress. Not requiring `DATABASE_URL` in production — a misconfigured deploy would run "healthy" but without accounts. No general limit — only three routes were protected. Adding `helmet` now — new dependency without approval.
- **Consequences:** The seed needs a retire step and the schema one more column on two tables. Every public query must filter `retiredAt is null` (one place per repository). The client sends the question `id` for progress. A deploy without `DATABASE_URL` fails fast.

### 2026-11-29 — Database layer: Drizzle, startup migrations, seed split into pure and DB parts

- **Context:** Implementing the schema, migrations and seed from `data-model.md`.
- **Decision:** `drizzle-orm` + `pg` (dev: `drizzle-kit`, `@types/pg`); `zod` validates `seed.json` and env; `argon2` hashes seed account passwords (Argon2id, 19 MiB, 2 iterations). Database column names are `snake_case`, TypeScript keys `camelCase`. Migrations are generated by `drizzle-kit` into `apps/api/drizzle/` and applied on server start before the seed. The seed is split: `db/seed-data.ts` (pure validation and mapping, unit-tested) and `db/seed.ts` (queries, one transaction). Passwords are hashed before the transaction, and only for accounts that do not exist yet.
- **Alternatives:** One `seed.ts` file — the mapping and validation could not be tested without a database.
- **Consequences:** The server exits with code 1 if migrations or the seed fail. Without `DATABASE_URL` the server starts without the database. The seed does not verify existing accounts' roles or passwords.

### 2026-11-29 — Data model approved

- **Context:** The tables, columns and indexes in [data-model.md](data-model.md) were proposed for owner review.
- **Decision:** The owner approved them as written: `users`, `auth_sessions`, `topics`, `questions`, `quiz_options`, `question_progress`, with the listed keys, checks and indexes.
- **Alternatives:** None recorded; the options were discussed in the earlier decisions (storage, ownership, decay on read).
- **Consequences:** The first Drizzle migration can be generated from this model. Later changes go through new migrations and a new entry here.

### 2026-11-29 — Cookie name and Origin check

- **Context:** The authentication decision requires an HTTP-only cookie and an `Origin` check on state-changing requests, but not the exact names and rules.
- **Decision:**
  - Cookie name: `__Host-auth` in production (so it needs `Secure`, `Path=/` and no `Domain`) and `auth` in development and tests (plain HTTP on localhost). (Renamed from `__Host-session` / `session`; see the Step 5.5 review decision.)
  - The Origin check applies to POST, PUT and DELETE under `/api`. The `Origin` header is compared with the request `Host` (host and port); no extra environment variable. A different `Origin` gives 403 `forbidden_origin`.
  - A missing `Origin`: in production rejected with 403 `forbidden_origin`; in development and tests allowed (so Supertest and tools work).
- **Alternatives:** One cookie name in all environments — `__Host-` cannot be used on plain HTTP. An `ALLOWED_ORIGIN` variable — one more setting that can be wrong. Allowing a missing `Origin` in production — weakens the check.
- **Consequences:** Behind Render's proxy the `Host` seen by Express must be the public one (`trust proxy` is set). Tests must send a matching `Origin` to test the check itself.

### 2026-11-29 — Rate limit for `POST /api/sessions`

- **Context:** Guests can call `POST /api/sessions` without login; it reads the database and returns a queue.
- **Decision:** `express-rate-limit` (already approved) limits `POST /api/sessions` per IP address, for example 60 requests per minute. Over the limit: HTTP 429 `too_many_requests`. Counters are in memory, like the auth limiters.
- **Alternatives:** No limit — a Guest could load the database freely. Limit only Guests — more code, and Users can also be abused. A separate service or Redis store — not needed on one instance.
- **Consequences:** No new dependency. The limit resets on restart or sleep. The value is a starting point and can be changed in code.

### 2026-11-29 — Seed: accounts and removed Questions

- **Context:** The seeding decision left the environment variable names and the case of a Question removed from `seed.json` open.
- **Decision:**
  - Variables: `SEED_USER_EMAIL`, `SEED_USER_PASSWORD`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
  - If a pair is not configured, that account is not created and the server logs a warning; the server still starts.
  - ~~A Question removed from `seed.json` stays in the database untouched.~~ Superseded by the Step 5.5 review decision: items missing from `seed.json` get `retiredAt` and are hidden from public queries; their progress is kept.
- **Alternatives:** Failing the start when the variables are missing — blocks a deploy for an optional test account. Deleting removed Questions — risks losing User progress.
- **Consequences:** The seed variables are listed in `.env.example` and `render.yaml` (`sync: false`).

### 2026-11-29 — Reuse rules

- **Context:** The code is written by several agents; without shared rules the same logic appears twice.
- **Decision:** (1) Every business rule (decay, queue priority, rounding, Readiness) has exactly one function in `apps/api/src/domain/`. (2) No SQL in routers; SQL lives only in repositories. (3) UI texts come only from the dictionaries `uk.ts` / `en.ts`, never inline in components. (4) Glossary terms are used in code names (`reviewedCount`, `readinessPercent`, `sessionScorePercent`, `'for_review'`, `'self_check'`). (5) A new shared component is extracted only when it is needed a second time.
- **Alternatives:** No explicit rules — duplication and drift between agents.
- **Consequences:** The reviewer checks these rules. Percent rounding half up exists once in the API (`domain/`) and once in the web `lib/` (the client computes `sessionScorePercent`); both are tested with the same cases from the requirements (62.5 gives 63).

### 2026-11-29 — Testing strategy

- **Context:** Requirements contain many exact rules (decay days, queue order, rounding) and a database is used.
- **Decision:** Domain functions are tested as plain functions (no mocks). Services are unit-tested with repository mocks. Routers are tested with Supertest and mocked repositories. A few integration tests run against a separate Neon test branch (`DATABASE_URL_TEST`); they are skipped when the variable is not set, so `npm run verify` works without a database. Frontend: React Testing Library with `fetch` mocked by `vi.stubGlobal`. Key flows: Playwright.
- **Alternatives:** Only integration tests — slow and need a database everywhere. Only mocks — would not catch SQL or migration errors. In-memory Postgres (pg-mem) — extra dependency, differs from real Postgres.
- **Consequences:** Fast `verify`; real SQL is covered by a small number of tests. The test branch must be created by the owner in Neon.

### 2026-11-29 — Readiness and Reviewed are calculated on the server, Session Result on the client

- **Context:** Decay is calculated on read, so the same rule must not exist in two places.
- **Decision:** The API returns `reviewedCount`, `readinessPercent` (per Topic) and the current (already decayed) `status` of each question. The client calculates only `sessionScorePercent` from the outcomes of the Session. The repository returns raw progress rows (`status`, `statusUpdatedAt`); the service applies `domain/decay.ts`, so the decay rule is not repeated in SQL. The suggested Topics (3 lowest `readinessPercent`) are chosen on the client, because the tie-break uses the locale collation of the interface language.
- **Alternatives:** Server returns raw statuses and the client computes everything — decay rule duplicated in the browser. Server computes the Session Result too — Sessions are not stored, so it would need the whole list of outcomes sent back.
- **Consequences:** `GET /api/topics` does a per-User scan of progress rows (hundreds of rows, acceptable). A decayed `Known` is still `Reviewed`.

### 2026-11-29 — Frontend structure, UI library and i18n

- **Context:** Several pages, two languages, dark theme with blue accents.
- **Decision:**
  - Routing with `react-router` (new dependency): `/` Dashboard, `/session` Session, `/session/result` Session Result, `/login`, `/register`. The running Session lives in a React Context (not in the URL); opening `/session` or `/session/result` without a Session redirects to `/`.
  - Data: plain `fetch` in a small `src/api.ts`, React state and hooks, controlled forms. No data-fetching library.
  - i18n: own dictionaries `i18n/uk.ts` and `i18n/en.ts` (same keys, typed), a `useI18n` hook and a Context. Language is saved in `localStorage` (errors ignored).
  - No UI library: Tailwind 4 and small own components.
  - Folders: by feature (`features/dashboard`, `session`, `auth`) plus `components/`, `lib/`, `hooks/`. See [frontend.md](frontend.md).
- **Alternatives:** TanStack Query — useful but extra for 4 requests. `i18next` — heavy for two languages. shadcn/Mantine — more code and dependencies than the UI needs. State-based pages without a router — no back button, no URLs for login.
- **Consequences:** One new frontend dependency (`react-router`). The Session is lost on reload; this matches the requirement (no Session Result after a closed tab).

### 2026-11-29 — API design: resources, texts, quiz check

- **Context:** The client needs Topics, a Session queue and a way to save a status.
- **Decision:**
  - `GET /api/topics`, `POST /api/sessions` (builds the queue; stores nothing), `PUT /api/progress/:questionId` (question `id`, uuid; idempotent: sets the status and its date to now). Auth endpoints as in the authentication decision. Full list in [backend.md](backend.md).
  - The API returns both languages (`{ uk, en }`) for names, prompts, answers and explanations; the client picks the language, so switching language needs no new request.
  - In `Quiz` the server sends the options with `isCorrect`, shuffled for each Session; the client checks the choice and shows the explanation. This works without a request for Guests and offline-tolerant for Users.
  - `GET /api/auth/me` returns `200 { user: null }` for a Guest (no 401 noise in the console).
- **Alternatives:** One language per request (`?lang=`) — a new request on every switch. A server-side check endpoint for Quiz — a round trip per answer, and Guests would still need it. Saving through `POST /api/sessions/:id/answers` — needs stored Sessions, which are out of scope.
- **Consequences:** A user can read the correct option in the network tab; accepted, because there is no competitive scoring and the answer is shown right after anyway. Payloads are slightly larger (both languages).

### 2026-11-29 — Error format

- **Context:** The UI must show errors in the interface language, so it needs stable codes.
- **Decision:** Every error response is JSON `{ "error": { "code": string, "message": string, "fields"?: { [fieldName]: string } } }`. `code` is machine-readable (`validation_error`, `invalid_credentials`, `email_taken`, `too_many_attempts`, `too_many_requests`, `unauthorized`, `forbidden_origin`, `not_found`, `quiz_not_enabled`, `internal_error`; added on 2026-11-29 for email verification: `email_not_verified` (403), `invalid_or_expired_link` (400), `email_send_failed` (502), `email_daily_limit_reached` (503); added in the review on 2026-11-29: `payload_too_large` (413, a JSON body over the size limit)); `message` is English, for developers and logs; `fields` maps a field name to a code (for example `password: "too_short"`). The UI translates `code` (and field codes) through the dictionary. HTTP statuses: 400 validation, 401 not logged in / bad credentials, 403 wrong Origin, 404 not found, 409 email taken, 429 too many attempts, 500 unexpected (details only in the log). One central Express error middleware produces all of them.
- **Alternatives:** Only a text message — cannot be translated. RFC 9457 problem+json — more fields than needed.
- **Consequences:** Every new error needs a code and two dictionary texts. Stack traces and SQL are never returned.

### 2026-11-29 — Types are shared with `import type`, no shared package

- **Context:** The web app needs the shapes of API responses.
- **Decision:** `apps/web` imports types from `apps/api` with `import type` only (for example the response types and `z.infer` types of the Zod schemas). No runtime import from `apps/api`, no shared workspace package.
- **Alternatives:** A `packages/shared` workspace — extra package and build setup. Duplicated types — drift.
- **Consequences:** Response types are the single source of truth in the API. The web `tsconfig` must be able to resolve `apps/api/src`; ESLint should forbid non-type imports from `apps/api`.

### 2026-11-29 — Validation with Zod

- **Context:** Rules say "validate input"; there are bodies, params and the seed file.
- **Decision:** Zod (new dependency) validates request bodies and params, the environment variables and `data/seed.json`. A small helper turns a `ZodError` into the error format.
- **Alternatives:** Hand-written checks — repetitive and untyped. Valibot / ArkType — smaller or faster, but less known; no need here.
- **Consequences:** Input types are inferred from schemas. An invalid seed stops the server start with a clear message.

### 2026-11-29 — Backend structure by feature

- **Context:** `server.ts` must be split before auth, topics, sessions and progress are added.
- **Decision:** `apps/api/src/` by feature: `auth/`, `topics/`, `sessions/`, `progress/`, each with `router` -> `service` -> `repository`. Shared folders: `db/` (connection, schema, migrations runner, seed), `config/` (env), `http/` (error middleware, validation helper, auth and Origin middleware). Pure rules live in `domain/` as plain functions without database access (decay, queue priority, rounding half up, Readiness). `server.ts` keeps `export const app`, `serveFrontend` and the `import.meta.main` check; it only wires middleware and routers. Details: [backend.md](backend.md).
- **Alternatives:** Layers at the top level (`routes/`, `services/`) — a feature touches many folders. Everything in `server.ts` — unmaintainable.
- **Consequences:** Domain rules are easy to test. Routers contain no SQL and no business rules. The `.ts` extension in relative imports and erasable syntax stay mandatory (so error classes do not use parameter properties).

### 2026-11-29 — Migrations: drizzle-kit, applied on server start

- **Context:** Render free has no shell step between build and start, and the seed runs on every start.
- **Decision:** Migrations are generated with `drizzle-kit generate` into `apps/api/drizzle/` and committed. On server start (only when run directly, not on import) the API applies pending migrations and then runs the seed. Migrations are only added, never edited after release. `drizzle-kit` is a dev dependency; the generated SQL files ship with the app.
- **Alternatives:** `drizzle-kit push` — no history, unsafe for production. Migrating in the Render build command — the build has no guaranteed database access and a failed migration would be hidden in the build log.
- **Consequences:** The first request after a deploy waits for migrations. With one instance there is no concurrent-migration problem; with several it would need a lock. The schema file must not import other project files (the `drizzle-kit` loader does not resolve `.ts` extensions reliably).

### 2026-11-29 — Database access: Drizzle ORM with `pg`

- **Context:** Neon PostgreSQL is decided; code must be typed and strict-mode friendly.
- **Decision:** `drizzle-orm` with the `pg` driver (`drizzle-orm/node-postgres`), a `Pool` created once in `db/`. New dependencies: `drizzle-orm`, `pg`, dev: `drizzle-kit`, `@types/pg`. The Neon connection string (with `sslmode=require`, pooled host) is in `DATABASE_URL`.
- **Alternatives:** `@neondatabase/serverless` — made for serverless/edge; this is a long-running Node service, so plain `pg` over TCP is simpler and works with any Postgres (also a local one). Prisma — heavy client and generation step. Kysely or raw SQL — less help with schema and migrations.
- **Consequences:** The first query after Neon wakes up can be slow, so the pool must have a connection timeout of several seconds and the health check `/api/version` must not touch the database. Typed schema is the source of truth for tables.

### 2026-11-28 — Authentication: own email + password, sessions in Neon

- **Context:** Users need saved progress; requirements ask for simple email + password register, login and logout only. The app is one Express service with one database, deployed on Render free (512 MB RAM, sleeps when idle).
- **Decision:**
  - Own authentication in the Express API: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
  - Passwords are hashed with Argon2id (`argon2` package, OWASP minimum: 19 MiB memory, 2 iterations, parallelism 1).
  - Sessions are stored in Neon: table `auth_sessions` (`id` = SHA-256 hash of the session token, `userId`, `expiresAt`). The browser gets the random token in an HTTP-only cookie (`Secure` in production, `SameSite=Lax`, `Path=/`, about 30 days, extended while the user is active).
  - Users have a role: `user` or `admin`. Roles are checked on the server only.
  - `/api/auth/register` and `/api/auth/login` are rate-limited with `express-rate-limit`. Login: at most 5 failed attempts per 15 minutes for the same email and the same IP address; successful logins are not counted; after the limit, further login attempts for that email and IP are refused until the 15-minute window ends, even with the correct password. Registration: at most 10 requests per hour per IP address. Over the limit the API answers HTTP 429 and the user sees a "too many attempts" message in the interface language. The counters live in the server's memory (the `express-rate-limit` default), so they reset on restart or sleep; this is accepted for the MVP.
  - `AUTH_SECRET` stays in the environment variables but is not used by sessions yet.
- **Alternatives:** JWT in a cookie — logout and role changes do not take effect until the token expires, and refresh tokens add complexity; with one service a stateless token gives no benefit. JWT in `localStorage` — can be stolen through XSS. External auth service (Clerk, Auth0, Supabase Auth) — an extra service and keys for a simple requirement. `scrypt` from `node:crypto` — no dependency, but needs more memory for the same strength on Render free. Hand-written rate limiter — less reliable than a maintained package.
- **Consequences:** Two new dependencies: `argon2`, `express-rate-limit`. One database query per authenticated request. Logout deletes the user's `auth_sessions` row, and "log out everywhere" is possible later. Render needs `app.set('trust proxy', 1)`. Security rules: the same error for a wrong email or password, email trimmed and lowercased with a unique index, password length 8–128, `Origin` check on state-changing requests, the password hash is never returned or logged. **Partly changed on 2026-11-29 (email verification):** register no longer logs in, the registration limit is replaced, the login limit also counts `email_not_verified`; see that decision.

### 2026-11-28 — Question ownership is ready for personal Collections

- **Context:** The planned feature `docs/features/personal-collections-import.md` adds private questions owned by a User. The MVP data model must support it without a rewrite.
- **Decision:** One `questions` table for public and private questions: `visibility` (`public` | `private`), `ownerId` (nullable: empty for seeded public questions; a public question may also have an owner, e.g. a future User-submitted question, so there is no check forbidding it), `topicId` (nullable: personal questions will belong to a Collection instead). In the MVP every question is `public`, has no owner (by seed, not by a database check) and has a topic. `collectionId` is added together with the feature. Progress is stored per `userId` + `questionId`, so it works the same for public and private questions.
- **Alternatives:** A separate table for personal questions — session queue, progress and `Readiness` would need two code paths. Only `ownerId` (empty = public) — simpler, but a future User-submitted public question with an author would not fit.
- **Consequences:** Queries for public content filter by `visibility = 'public'`. `slug` is required only for seeded public questions.

### 2026-11-28 — Decay periods come from environment variables with defaults

- **Context:** Requirements say the decay periods are configurable: `KNOWLEDGE_TTL_DAYS=14`, `REVIEW_TTL_DAYS=30`.
- **Decision:** The API reads `KNOWLEDGE_TTL_DAYS` and `REVIEW_TTL_DAYS` from the environment and falls back to `14` and `30` when they are not set.
- **Alternatives:** Constants in code — simpler, but contradicts the requirement.
- **Consequences:** Nothing has to be set on Render. `.env.example` lists both variables with the default values for documentation.

### 2026-11-27 — PR title and description are generated

- **Context:** PR titles must follow Conventional Commits (they become the commit on `develop` after squash), and an empty PR description is useless for review.
- **Decision:** One GitHub Actions workflow `.github/workflows/pr.yml` (`actions/github-script`, no AI). If the title is invalid it generates one: `chore(release): <date>` for `develop` → `master`, else the first valid commit message, else the branch name. It fills the "Changes" section with the commits and changed files grouped by area, and fails if the final title is still invalid. `release` is an allowed scope, only for `chore(release)`.
- **Alternatives:** Copilot summary — manual and paid; an AI API in the workflow — paid key.
- **Consequences:** Summary, How to test and Checks are still written by hand. When an AI agent opens the PR it fills the whole template (`AGENTS.md`).

### 2026-11-27 — Git workflow: develop / master, squash, rebase

- **Context:** `master` is deployed, so it must only receive checked work.
- **Decision:** Work branches `<type>/<short-name>` from `develop`, PRs into `develop` with Squash and merge, releases `develop` → `master` with a merge commit. Work branches are updated with `git rebase origin/develop` and `git push --force-with-lease`; `develop` and `master` are never rebased. Full rules: `docs/git-workflow.md`.
- **Alternatives:** Only `master` — every merge would deploy unchecked work. Merging `develop` into work branches — noisy history.
- **Consequences:** History on `develop` is linear, one commit per PR. A rebase rewrites the branch, so it needs a force push.

### 2026-11-27 — CI and deploy are configured in the repository

- **Context:** Deploy must start automatically after a merge into `master`, but only if the code works.
- **Decision:** GitHub Actions `ci.yml` runs `npm ci` and `npm run verify` on every PR and on pushes to `develop` and `master`. Render is configured by the Blueprint `render.yaml` (region Frankfurt, branch `master`, health check `/api/version`, `autoDeployTrigger: checksPass`). Secrets use `sync: false` and are entered in the Render dashboard; `AUTH_SECRET` is generated by Render.
- **Alternatives:** Configuring the service by hand in the dashboard — settings are not visible or reviewable in the repo.
- **Consequences:** A red CI on `master` blocks the deploy. Changing a setting = editing `render.yaml` and releasing it.

### 2026-11-27 — Data storage: Neon PostgreSQL

- **Context:** User progress (question statuses and dates) is the core value of the app and must survive restarts and redeploys.
- **Decision:** Managed PostgreSQL on Neon (free plan). One Neon branch for local development, the main branch for the deployed app.
- **Alternatives:** In memory or JSON file — data is lost on restart on free hosting. MongoDB Atlas — the data is relational (users, topics, questions, per-user statuses).
- **Consequences:** Needs `DATABASE_URL` in `.env` and on Render; schema and migrations are decided in Step 5.

### 2026-11-27 — Hosting: Render free web service

- **Context:** A live link makes the portfolio project stronger; the starter runs as one Node.js service.
- **Decision:** One Render free web service (build `npm ci --include=dev && npm run build`, start `npm start`).
- **Alternatives:** Render PostgreSQL — expires after 30 days, so the database stays on Neon.
- **Consequences:** The service sleeps after 15 minutes without traffic; the first request then takes about a minute. No background jobs can be relied on.

### 2026-11-27 — Status decay is calculated on read

- **Context:** `Known` becomes `For Review` after 14 days and `Unknown` after 30 days, both counted from the same `Known` answer. A manually marked `For Review` becomes `Unknown` after 30 days from the mark.
- **Decision:** Store the status and the date it was set; the current status is calculated when it is read: `Known` is `For Review` from day 14 and `Unknown` from day 30 after the date it was set; `For Review` set manually is `Unknown` from day 30 after the date it was set; `Unknown` and `New` never change. The 30 days are not restarted when `Known` becomes `For Review`.
- **Alternatives:** A scheduled job that updates statuses — does not run while the free Render service sleeps.
- **Consequences:** No scheduler; statuses are always correct at the moment they are shown.

### 2026-11-27 — Training sessions are not stored in MVP

- **Context:** Guests have no account; training history for Users is out of scope.
- **Decision:** The API builds the session queue; each User answer immediately updates that question's status; the Session Result is calculated on the client. Guests write nothing to the database.
- **Alternatives:** Storing sessions — needed only for training history, which is out of scope.
- **Consequences:** Adding training history later means adding a new table, without rewriting existing data.

### 2026-11-27 — Seeding

- **Context:** Public content lives in `data/seed.json` and must be updatable over time (new questions, enabling quiz per topic).
- **Decision:** The seed runs on every server start and never creates duplicates: topics are matched by `slug`, questions by their own `slug`. The seed never changes user progress. Two accounts are created on start: a test user (role `user`) and an admin (role `admin`); their emails and passwords come from environment variables, not from `seed.json`. The test user gets the demo progress from `seed.json` once, when the account is created; after that its progress changes like any other User's.
- **Alternatives:** Seeding by hand once — new questions and quiz updates would need a manual step after every deploy.
- **Consequences:** Updating public content = edit `seed.json`, push, redeploy. Editing a question's text keeps its progress because the `slug` does not change. Items removed from `seed.json` are retired, not deleted (Step 5.5 review decision).
