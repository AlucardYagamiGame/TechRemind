# Product Requirements

> **Status:** MVP requirements ready

This file describes **what** TechRemind must do. Write it in English.

Keep **how** it is built (technical decisions) in `docs/architecture/`. Domain terms are defined in `docs/glossary.md`: use them exactly.

---

## 1. Product overview

**TechRemind** is a universal deterministic trainer for revising and checking knowledge in any subject, with no AI at its core: for tests, exams, admission or interviews. The first public topics are technical, and own topics (private `Collection` decks) are a planned feature (section 4, "Out of scope"). Questions are grouped into public topics (such as JavaScript, React, and SQL) in Ukrainian and English, and the application tracks honest per-topic readiness including two-stage knowledge decay (14 days to `For Review`, 30 days to `Unknown`, both counted from the same `Known` answer).

Target users: anyone revising a subject, such as school pupils and students preparing for tests, exams or admission, and developers preparing for technical interviews—both guests trying a quick session and registered users tracking long-term readiness across topics.

## 2. Users

- **Guest:** unauthenticated visitor. Can browse public topics, run `Self-Check` or `Quiz` sessions on public topics, and view the current `Session Result`, with no saved progress, and no Dashboard readiness percentages.
- **User:** registered user (`email` + `password`) with a verified email, who is logged in. An account is created only after the email is confirmed with a `Verification code`. An `Unverified account` can only be left over from the earlier registration by link: it cannot log in. Has all Guest capabilities, plus persistent per-question statuses (`New` by default until answered), Dashboard `Reviewed` counts and `Readiness` percentages, prioritized queues, and automatic 14-day / 30-day status expiration.
- **Admin:** seeded account with role `admin`. It has the same capabilities as a User and also sees Analytics; other admin tools are out of scope.

## 3. User stories

1. As a Guest or User, I want to browse public `Topic` cards, see total question counts and whether `Quiz` is enabled (`"Quiz is still in development"` when unavailable), select topics, set question count via slider (with `Easy`, `Medium`, `Hard` and `All` presets), and start a `Self-Check` or `Quiz` `Session`, so that I can practice immediately at the right volume.
2. As a Guest or User, I want to practice in `Self-Check` mode where I can skip a question without changing its status, or rate myself (`Known`, `Unknown`, or `For Review`) with or without revealing the reference answer first, so that I honestly check my recall.
3. As a Guest or User, I want to practice quiz-enabled public topics in `Quiz` mode with shuffled answer options and the ability to skip, so that I verify my knowledge objectively (`correct = Known`, `incorrect = Unknown` with explanation shown) without memorizing option positions.
4. As a Guest or User, I want a `Session Result` summary showing `Known`, `Unknown`, `For Review`, and `Skipped` counts with `Skipped` excluded from the session percentage, so that I immediately see what needs review.
5. As a User, I want to register by confirming my email with a `Verification code` sent to me and then choosing a password (which logs me in), and log in later with my email and password, so that my email is proven to be mine, my progress persists across sessions, the Dashboard displays per-topic `Reviewed` counts, `Readiness` percentages, session queues prioritize `For Review` and `Unknown` before `New` and `Known`, and statuses automatically decay (`Known` → `For Review` after 14 days and → `Unknown` after 30 days from the same answer; manual `For Review` → `Unknown` after 30 days from the mark).
6. As a Guest or User, I want to switch the interface and public questions between Ukrainian (`uk`) and English (`en`), so that I can prepare in the language of my target exam or interview.

## 4. Scope

### In scope (MVP)

- Public bilingual (`uk`, `en`) question bank grouped by `Topic`, seeded from `data/seed.json` (no public editing UI in MVP).
- Per-topic gradual quiz rollout (`quizEnabled`): topics without quiz options remain available for `Self-Check` and display `"Quiz is still in development"` (`"Квіз ще в розробці"` in `uk`) so Quiz cannot be started on unready topics. In `Quiz` mode, Topics with `quizEnabled: false` cannot be selected (their checkbox is disabled and labeled `"Quiz is still in development"`), so a Quiz `Session` never mixes quiz-enabled and quiz-disabled Topics.
- Simple authentication (`email` + `password` register, login, logout; email verification by code; no password reset or OAuth).
- Registration flow: the visitor enters an email, receives a 6-digit `Verification code`, enters it, and only then chooses a password; the account is created at that last step and the User is logged in. No account exists and no password is stored before the code is confirmed. A code belongs to one `Registration attempt` (the browser tab that asked for it): a request made by someone else for the same email does not stop it from working. A code is valid for 15 minutes, works once, allows 5 wrong entries, and "Resend code" replaces it within the same attempt. Seeded accounts (test user, admin) are verified. Every request for a code, including "Resend code", needs a passed `Human check` (Cloudflare Turnstile): without a valid token the request is refused before anything else, nothing is sent and nothing counts towards the limits. Limits (fixed values in the code, not configurable; see section 6): one request to send an email per 60 seconds, at most 5 requests per hour per email address. The limits count the requests for a code (the first one and "Resend code"), not only the emails actually sent. A request is not counted towards these limits when it ends with an email sending error (network or provider error), with the daily cap error, or when it is itself refused by a limit ("too many attempts"); so after a failed send the code can be requested again at once. Requests refused by input validation are not counted.
- Global daily cap on verification emails: the whole application sends at most a configurable number of verification emails in any 24 hours (default 250, below the daily limit of the email provider). The 24 hours are a rolling interval counted back from the moment of the request, like in the decay rule; time zones are not used. When the cap is reached, a request for a code sends nothing and changes nothing, and the User sees a clear error in the interface language ("emails cannot be sent now, try again later"). The daily cap is the only configurable value of the registration flow.
- Login limits (fixed values in the code): at most 5 failed login attempts per 15 minutes for the same email and IP address. When registration is completed, the counter for that email and the IP address of that request is cleared; counters of other IP addresses expire by themselves within 15 minutes.
- Dashboard (dark theme with blue accents and stat cards):
  - For **Guest**: public Topic cards with total question counts, quiz availability state, and topic selection checkboxes.
  - For **User**: all Guest elements plus per-topic `Reviewed` count (questions with status other than `New`), `Readiness` percentage (`Known / total in Topic`).
- Training setup: select one or more Topics, choose `Self-Check` or `Quiz` mode, and adjust question count via slider (`1..available`) with automatic `Easy` (25% of `available`), `Medium` (50%), `Hard` (75%) and `All` (100%) preset state and disabling of presets that add nothing to the choice.
- Session queue priority for signed-in Users: `For Review`, `Unknown` and `New` (never answered) on one level in random order, then `Known` last, with no duplicates in a Session.
- `Self-Check` mode (skip leaves saved status unchanged, reveal answer, grade `Known` / `Unknown` / `For Review`) and `Quiz` mode (shuffled options per quiz, skip leaves saved status unchanged, immediate check + explanation on wrong answer).
- `Session Result` summary (`Known`, `Unknown`, `For Review`, `Skipped`; percentage = `Known / (total in Session - Skipped)`).
- Two-stage automatic status decay for registered Users (configurable `KNOWLEDGE_TTL_DAYS=14`, `REVIEW_TTL_DAYS=30`):
  - `Known` → `For Review` after 14 days without re-confirmation (lowering Topic `Readiness`).
  - `Known` → `Unknown` after 30 days from the same `Known` answer without re-confirmation (the 30 days are not restarted when it becomes `For Review`).
  - `For Review` marked manually → `Unknown` after 30 days from the mark.
- Full Ukrainian and English UI + public question switching.
- Profile page for a User: the email, the interface language and log out, as in the design draft.
- Profile photo (`avatar`) of a User: the User can upload their own picture, stored in Cloudinary (decision of 2026-12-16 in `docs/architecture/decisions.md`). Without a photo the first letter of the email is shown, as before. The upload is allowed only for a logged-in User, only PNG, JPEG or WebP (no SVG), and the file is checked and cropped by Cloudinary, not by this server. Without the `CLOUDINARY_*` variables the upload answers `503 avatar_unavailable`.

### Training history

- A finished Session of a User is saved with its date, mode, Topics and the `Known` / `Unknown` / `For Review` / `Skipped` counts. A Session that was closed without finishing is not saved. Guests have no history.
- The History page lists them newest first. A User can delete one entry or clear the whole history; question statuses and `Readiness` do not change.
- Entries are kept for 30 days.

### Analytics

- Only an Admin sees Analytics: a Guest is refused with `401`, a User with `403`.
- `Total users` and `Topic popularity` are defined in the glossary. Unverified accounts, Admins and the seeded test user are not counted.
- Topics are listed from the most to the least popular; a Topic nobody practiced shows `0`.

### Personal Collections (Admin first)

Details and the planned steps: [docs/features/personal-collections-import.md](features/personal-collections-import.md). Decisions: "Private Collections" in [decisions.md](architecture/decisions.md).

- At first only an Admin can use it: a Guest is refused with `401`, a User with `403`. Later the same endpoints open to every User with lower limits.
- An Admin creates, renames and deletes `Collection` decks, and adds, edits and deletes single Questions in them. A Collection and its Questions are visible only to the owner; another account's id gets `404`, never the data.
- A Question has a prompt and an answer in Ukrainian, English or both. A Collection may have Questions without a translation (`Missing translation`): the Dashboard card says so, the Session still starts and shows the other language for such a Question.
- Questions can also be added from an `Import file` (`.md` or `.txt`, one language per file, format in the feature doc). The preview writes nothing and shows format errors and Duplicates; the confirm adds the new items in one transaction. A file can be imported again later into an existing Collection.
- A `Duplicate` is a Question of the same owner with the same prompt after normalising the text (in any of the owner's Collections, or earlier in the same file). It is not added unless the owner answers Yes in the "Add with duplicates?" dialog of an import (Yes adds all items, No only the new ones, Cancel adds nothing). Other accounts are never compared.
- AI format cleaning (planned, 2026-12-19): only when the preview of an Import file text shows format errors or finds no Questions, the owner may press "Fix the format with AI". The server sends the text to Google Gemini, which may only rearrange it into the Import file format: it never adds, answers, rephrases or translates. Items whose words are not taken from the text are left out and counted. The result is shown in the normal preview, and nothing is added without the normal confirm. A question line wrapped whole in `**` or `__` is unwrapped by the parser itself, without AI.
- Generate translations (planned, 2026-12-20): the "Generate translations" button on a Collection row (shown only when the Collection has Questions and a language or an explanation is missing for some of them) translates the existing Questions with a machine translation service (DeepL, then Microsoft Azure Translator when DeepL fails), uk <-> en only. For each Question it fills only what is empty: the whole other language (question, answer, explanation) when one language is empty, or only the explanation when both languages have the question but the explanation exists in one. The direction is decided per Question, so 10 English-only and 5 Ukrainian-only Questions become 15 Questions in both languages. Text that is already there is never changed, code blocks and the Source line are not translated, and nothing new is generated. A translation over 5,000 characters is not saved and is counted as skipped. Translations are saved even when they create a `Duplicate`; after the whole translation is saved, the app checks the newly filled texts for Duplicates (same language only, as everywhere) and shows the found ones in a notification. A Question and its own translation are never Duplicates.
- Limits per role (constants in one file): User 20 Collections, 100 Questions per Collection, 100 items per import; Admin 50, 200, 200; at most 5,000 characters per field; a file body at most 100 kB. Over a limit the API answers `409 limit_reached`.
- A Collection is trained in `Self-Check` only, next to public Topics; `Quiz` is not available for it. Progress, `Readiness` and statuses work as for public Questions.
- Collection-only Sessions are not saved in the History.

### Out of scope

- Similar-text (fuzzy) duplicate detection, choosing a second-language file for existing Questions, moving a Question between Collections, and sharing a Collection: see [docs/features/personal-collections-import.md](features/personal-collections-import.md).
- User requests to add questions to public Topics: see [docs/features/public-question-requests.md](features/public-question-requests.md).
- Question freshness for public Questions: technology version, primary sources, verified date and revision history: see [docs/features/question-freshness.md](features/question-freshness.md).
- Admin tools: reviewing User-submitted questions (approve / reject): see [docs/features/public-question-requests.md](features/public-question-requests.md).
- `pdf` and `docx` file parsing: see [docs/features/import-pdf-docx.md](features/import-pdf-docx.md).
- Mixed mode (`Self-Check` + `Quiz` combined in one session): see [docs/features/mixed-mode.md](features/mixed-mode.md).
- Keeping the running Session in `sessionStorage` so that a page reload (F5) does not lose it, for Guest, User and Admin: see [docs/features/session-restore.md](features/session-restore.md).
- Password reset: see [docs/features/password-reset.md](features/password-reset.md).
- OAuth (social login) and changing the email address of an account.
- AI/LLM answer evaluation, embeddings, or AI-generated questions at runtime.

## 5. Acceptance criteria

### Story 1: Dashboard, topic selection, volume, start

- Given I open the Dashboard as a Guest or User, when it loads, then I see a card for every `Topic` with its total question count and Quiz state (`"Quiz is still in development"` when `quizEnabled` is `false`).
- Given I open the Dashboard, when I look at the training mode, then `Self-Check` is selected by default.
- Given the mode is `Self-Check`, when I look at the Topics, then every Topic can be selected.
- Given the mode is `Quiz`, when I look at the Topics, then Topics with `quizEnabled: false` are disabled and labeled `"Quiz is still in development"`.
- Given a Topic with `quizEnabled: false` is selected in `Self-Check`, when I switch to `Quiz`, then that Topic is unselected and a message tells me why.
- Given the selected Topics have `available` questions, when I move the slider, then the range is `1..available` and the `Difficulty Preset` matches the value: `All` when the value is `available`, otherwise `Easy` up to the `Easy` value, `Medium` up to the `Medium` value and `Hard` above it. Preset values are 25% (`Easy`), 50% (`Medium`), 75% (`Hard`) and 100% (`All`) of `available`, rounded half up, at least 1. `Easy`, `Medium` and `Hard` are disabled when their value equals `available` or is not greater than the previous preset's value.
- Given I selected one or more Topics, when the slider appears, then its starting value is `min(20, available)`.
- Given the slider value is larger than `available` after I unselect a Topic, then the slider value is set to the new `available`.
- Given a Difficulty Preset is enabled, when I click it, then the slider is set to the value of that preset.
- Given no Topic is selected, when I look at the start button, then it is disabled.

### Story 2: Self-Check

- Given a question is shown, when I skip it, then its saved status does not change and the next question is shown.
- Given a question is shown, when I rate it `Known`, `Unknown` or `For Review`, with or without revealing the answer, then for a User the status and its date are saved immediately, and for a Guest nothing is saved.
- Given I did not rate a question, even if I revealed the answer, when I move to the next question or press the Finish button, then the question is counted as `Skipped` and its saved status does not change.
- Given I answered or skipped the last question, when the Session ends, then the `Session Result` is shown.
- Given I am past the first question of a Session (`Self-Check` or `Quiz`), when I press "Previous", then I see an earlier question with its answer and my result for it, I cannot change them and nothing is saved; going back to the current question shows it as I left it.
- Given a Session has only one question, when I answer or skip it, then the `Session Result` is shown.
- Given I am a User and I rate a question `Known`, `Unknown` or `For Review`, when saving the status fails (network or server error), then I see an error message in the interface language, the answer is still counted in the `Session Result`, and the saved status does not change.

### Story 3: Quiz

- Given a `Quiz` question is shown, then every option is shown exactly once and the position of the correct option is not fixed (the order is shuffled again for each Session).
- Given I choose the correct option, then the status becomes `Known`. Given I choose a wrong option, then the status becomes `Unknown`, the correct option is shown, and the explanation is shown if the question has one (otherwise only the correct option is shown).
- Given I skip a question, then its saved status does not change.
- Given I am a Guest, when I answer a `Quiz` question, then the result of the answer is shown for this Session only and nothing is saved.
- Given I answered or skipped the last `Quiz` question, when the Session ends, then the `Session Result` is shown.
- Given I am a User and I choose an option in a `Quiz` question, when saving the status fails (network or server error), then I see an error message in the interface language, the answer is still counted in the `Session Result`, and the saved status does not change.

### Story 4: Session Result

- Given a Session is finished, then I see the `Known`, `Unknown`, `For Review` and `Skipped` counts and the percentage `Known / (total in Session - Skipped)`. Example: 20 questions, 4 `Skipped`, 10 `Known` gives 63%.
- Given a percentage is shown (`Session Result` or `Readiness`), then it is rounded to a whole number, half up (62.5% is shown as 63%).
- Given every question in the Session was skipped, then a dash is shown instead of a percentage (the ring's accessible name is `"No answers"`, with no visible caption).
- Given I press the Finish button before answering anything, then the same dash is shown.
- Given I press the Finish button before the last question, then I see the `Session Result` for the answers given so far; questions not yet shown are not counted in `total in Session` for the percentage, while the heading line still shows how many questions the Session had. Example: 20 questions, 5 shown and answered, 3 `Known` gives 60%.
- Given a question is shown and I took no action on it, when I press the Finish button, then it is counted as `Skipped` and its saved status does not change.
- Given I close the tab in the middle of a Session, then the statuses already saved stay saved and no `Session Result` is shown.

### Story 5: Account, progress, decay

- Given a valid email that is not registered, when I submit it on the registration page, then a 6-digit `Verification code` is sent to it in the interface language, I see the code step on the same page, and no account is created.
- Given the email belongs to a verified account, when I submit it, then I see an "already registered" error, no email is sent and nothing changes.
- Given the email is not a valid email address, when I submit it, then I see a validation error.
- Given I am on the email step, then I see the `Human check`, and "Get the code" works only after it has passed.
- Given the `Human check` fails, its token is missing, expired or already used, then the request is refused with a message in the interface language, no email is sent, nothing counts towards the limits and I can try again with a new check.
- Given the `Human check` cannot be loaded (for example an ad blocker blocks it) or its service is not available, then I see a message in the interface language and no email is sent.
- Given I click "Resend code", then the `Human check` must pass again before a new code is requested.
- Given sending the email fails (network or provider error), then I see an error message in the interface language, this request does not count towards the limits of 60 seconds and of 5 per hour, and I can request the code again immediately; an earlier code of the same `Registration attempt` still works.
- Given I enter the right code, then I see the password step.
- Given I enter a wrong, expired (15 minutes or more), used or replaced code, then I see the same error for every case and stay on the code step.
- Given 5 wrong entries of a code, when I enter the right one, then it is refused; a newly requested code works.
- Given someone else requests a code for my email, then the code of my `Registration attempt` still works, and they cannot complete a registration without a code from my mailbox.
- Given I passed the code step and enter a password of 8 to 128 characters, then the account is created with a verified email, I am logged in, and I see the Dashboard as a User with a confirmation in the interface language that the email is verified.
- Given the password is shorter than 8 or longer than 128 characters, then I see a validation error and the code is not used up.
- Given the code stopped being valid between the code step and the password step, when I submit the password, then I return to the code step with the error.
- Given an `Unverified account` exists for the email, when I complete registration, then that account becomes verified with the password I just chose.
- Given I reload the page in the middle of registration, then I start again from the email step.
- Given a registered email with the correct password and a verified email, when I log in, then I am logged in and see the Dashboard as a User.
- Given an `Unverified account`, when I log in with any password, then I see the same generic error as for a wrong email or password.
- Given a wrong email or a wrong password, when I log in, then I see the same generic error in both cases.
- Given I am on the code step, when I click "Resend code" and the limits allow, then a new code is sent, the previous code of this `Registration attempt` stops working and I see a confirmation.
- Given I requested a code for an address less than 60 seconds ago, when I request one again, then no email is sent and I see a "too many attempts" message in the interface language.
- Given I made 5 counted requests for the same email address within the last hour, when I make a sixth request, then no email is sent and I see a "too many attempts" message in the interface language. Requests that ended with an email sending error, with the daily cap error, or that were refused by a limit are not counted.
- Given a request for a code ended with a sending error, when I request it again immediately, then the request is processed (not refused for the 60-second limit).
- Given the limit window has ended, when I request an email again, then the request is checked normally.
- Given the application has already sent the configured maximum number of verification emails in the last 24 hours (default 250), when I request a code, then no email is sent, nothing changes, and I see an error in the interface language that emails cannot be sent now and I should try again later. The error is the same for any email address. This request does not count towards the limits of 60 seconds and of 5 per hour.
- Given the daily cap has been reached, when the oldest emails leave the 24-hour window and fewer verification emails than the cap were sent in the last 24 hours, then requests for a code work normally again.
- Given the daily cap is changed in the configuration (for example to 10), then the application sends at most that number of verification emails in any 24 hours. The limits of 60 seconds, 5 per hour, 5 failed logins, 15 minutes and 5 wrong entries of a code are not configurable.
- Given the seeded test user and admin accounts, when I log in with their configured credentials, then I am logged in without any email verification.
- Given I made 5 failed login attempts with the same email from the same IP address within 15 minutes, when I try to log in again, then the attempt is refused with a "too many attempts" message in the interface language, even if the password is correct.
- Given the 15-minute limit window has ended, when I try to log in again, then the attempt is checked normally. Successful logins are not counted towards the limit.
- Given I had 5 failed login attempts for an email from one IP address, when I complete registration for that email from the same IP address, log out and log in within the same 15 minutes, then the login is checked normally. Counters of other IP addresses are not cleared and expire by themselves.
- Given I am logged in, when I log out, then I see the Dashboard as a Guest and requests for User data are refused.
- Given I am a Guest, when I open the Dashboard, then I see no `Reviewed` counts, and no `Readiness` percentages.
- Given I am a User, when I open the Dashboard, then I see `Reviewed` and `Readiness` for every Topic.
- Given a Topic has 40 questions and 12 are `Known`, when one `Known` answer becomes `For Review` by decay, then the Topic `Readiness` drops from 30% to 28% (11 / 40, rounded half up).
- Given I am a User, when a Session queue is built, then `For Review`, `Unknown` and `New` questions come first, mixed in random order, then `Known` questions (oldest status date first), and no question appears twice. `Known` questions with the same status date are ordered randomly.
- Given I am a Guest, when a Session queue is built, then the questions are taken from the selected Topics in random order and no question appears twice.
- A day in the decay rule is a 24-hour interval counted from the moment the status was set; calendar days and time zones are not used.
- Given a `Known` answer is 13 days old, then its status is `Known`; at 14 days it is `For Review`; at 30 days it is `Unknown`.
- Given a manually set `For Review` is 29 days old, then its status is `For Review`; at 30 days it is `Unknown`.
- Given I answer a question again, then its date is reset and the countdown starts again.

### Story 6: Language

- Given I open the application for the first time, then the browser languages are checked in their order and the first one that starts with `uk` or `en` (for example `uk-UA`, `en-GB`) sets the language; if none matches, the language is `en`.
- Given I switch the language, then the interface and the public questions change, and my choice is saved in `localStorage`.
- Given `localStorage` is empty, broken or unavailable, then the application still works with the default language.

## 6. Data

Based on `data/seed.json` and the decisions in `docs/architecture/`. Texts that exist in two languages are stored as `{ uk, en }`, except a Quiz option, which has `uk` and `en` directly next to `isCorrect`.

### User

| Field | Type | Rules |
| --- | --- | --- |
| `email` | text | Required. Trimmed and lowercased. Unique. |
| password | text | Required, 8 to 128 characters. Stored only as a hash and never returned. |
| `role` | `user` or `admin` | Required. |
| `avatarUrl` | text | Optional. The address of the photo in Cloudinary, built by the server; empty means the first letter of the email is shown. |
| `emailVerifiedAt` | date | Set when the account is created by registration or by the seed. Empty only for an `Unverified account` left from the earlier registration by link. |

Email verification. All values are fixed in the code and are not configurable, except the daily cap. The limits per email address count requests for a code (the first one and "Resend code"), not only the emails actually sent. A request that ends with an email sending error or with the daily cap error is not counted, and neither is a request refused by a limit itself; so after a failed send the code can be requested again at once.

| Rule | Value |
| --- | --- |
| `Verification code` | 6 digits |
| `Verification code` lifetime | 15 minutes from the moment the email was sent (fixed) |
| `Verification code` use | Once; 5 wrong entries; only the latest code of its `Registration attempt` works (fixed) |
| `Human check` | Required for every request for a code, including "Resend code" (Cloudflare Turnstile; a token works once and for 5 minutes) |
| Minimum time between two counted requests to send an email to the same address | 60 seconds (fixed); a request that ended with an email sending error or the daily cap error, or was refused by a limit, is not counted |
| Maximum counted requests to send an email per hour | 5 per email address (fixed); a request that ended with an email sending error or the daily cap error, or was refused by a limit, is not counted |
| Failed login attempts | 5 per 15 minutes per email and IP address (fixed) |
| Counter after registration is completed | The failed-login counter for that email and the IP address of that request is cleared (fixed) |
| Global daily cap on verification emails sent by the whole application | 250 in any 24 hours by default (rolling 24-hour interval counted back from the moment of the request; configurable; the only configurable value here; the default is below the daily limit of the email provider) |
| Language of the email | the interface language when the email was requested (`uk` or `en`) |

### Topic

| Field | Type | Rules |
| --- | --- | --- |
| `slug` | text | Required. Unique. |
| `name` | `{ uk, en }` | Required. |
| `description` | `{ uk, en }` | May be empty (one Topic in the seed has none). |
| `quizEnabled` | boolean | Required. |

### Question

| Field | Type | Rules |
| --- | --- | --- |
| `slug` | text | Required. Unique. |
| `topicSlug` | text | Required. Must refer to an existing Topic. |
| `prompt` | `{ uk, en }` | Required, both languages not empty. |
| `answer` | `{ uk, en }` | Required, both languages not empty. |
| `quizOptions` | list | Required when the Topic has `quizEnabled: true`. Empty when `quizEnabled` is `false`. |
| `explanation` | `{ uk, en }` | Optional. |

### Quiz option

| Field | Type | Rules |
| --- | --- | --- |
| `uk` | text | Required. Option text in Ukrainian. |
| `en` | text | Required. Option text in English. |
| `isCorrect` | boolean | Required. Exactly one option of a Question is `true`. |

### Question progress (per User and Question)

| Field | Type | Rules |
| --- | --- | --- |
| `status` | `known`, `unknown` or `for_review` | `New` means there is no record. `Skipped` is never saved. |
| date the status was set | date | Required. The current status is calculated from it when it is read. |

A Question in a Topic with `quizEnabled: true` has at least 2 quiz options and exactly one of them has `isCorrect: true`.

In the current seed every Question in a Topic with `quizEnabled: true` has 3 or 4 options, exactly one correct, and an explanation.

## 7. Open questions

1. **Delivery check.** Before release, verification emails must be tested on 2-3 real mailboxes (for example Gmail and ukr.net), including the Spam folder; the result is recorded in `docs/architecture/decisions.md`.

## Contact us

As a User, I want to write to support or leave feedback from the application.

- Given I am a User, when I send a topic (`Support` or `Feedback`) and a message of 10 to 450 characters (spaces at the start and the end do not count), then the message is emailed to `tech-remind@ukr.net` with my email as the reply address, and I see a confirmation.
- Given I sent 3 messages within an hour, when I send one more, then it is refused and my text stays in the field. The limit counts messages of my account, not of my IP address: other Users on the same network are not affected.
- Given my message was sent, then the form is replaced with a confirmation (an envelope, "Message sent") and the button "Send another message?", which shows an empty form again. The confirmation stays when I open another page and come back, until I press the button or close the tab.
- Given the limit of messages is reached, then the error says how long to wait ("Try again in 25 min"), taken from the `Retry-After` header; when the answer has no such header, the page says "Try again in 1 hour".
- Given I am a Guest, when I open `/contact`, then I am sent to the Dashboard.
