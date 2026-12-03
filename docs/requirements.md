# Product Requirements

> **Status:** MVP requirements ready

This file describes **what** TechRemind must do. AI agents read it before planning or implementing anything (it is loaded automatically through `opencode.jsonc`), so clear requirements lead to better code. Write it in English.

Keep **how** it is built (technical decisions) in `docs/architecture/`. Domain terms are defined in `docs/glossary.md`: use them exactly.

---

## 1. Product overview

**TechRemind** is a deterministic trainer for technical interviews and tech checks with no AI at its core. Questions are grouped into public topics (such as JavaScript, React, and SQL) in Ukrainian and English, and the application tracks honest per-topic readiness including two-stage knowledge decay (14 days to `For Review`, 30 days to `Unknown`, both counted from the same `Known` answer).

Target users: developers preparing for technical screenings or interviews—both guests trying a quick session and registered users tracking long-term readiness across topics.

## 2. Users

- **Guest:** unauthenticated visitor. Can browse public topics, run `Self-Check` or `Quiz` sessions on public topics, and view the current `Session Result`, with no saved progress, no Dashboard readiness percentages, and no suggested topics.
- **User:** registered user (`email` + `password`) with a verified email, who is logged in. An account whose email is not verified yet is an `Unverified account`: it cannot log in. Has all Guest capabilities, plus persistent per-question statuses (`New` by default until answered), Dashboard `Reviewed` counts and `Readiness` percentages, suggested weak topics, prioritized queues, and automatic 14-day / 30-day status expiration.
- **Admin:** seeded account with role `admin`. It has the same capabilities as a User and also sees Analytics; other admin tools are out of scope.

## 3. User stories

1. As a Guest or User, I want to browse public `Topic` cards, see total question counts and whether `Quiz` is enabled (`"Quiz is still in development"` when unavailable), select topics, set question count via slider (with `Easy`, `Medium`, `Hard` and `All` presets), and start a `Self-Check` or `Quiz` `Session`, so that I can practice immediately at the right volume.
2. As a Guest or User, I want to practice in `Self-Check` mode where I can skip a question without changing its status, or rate myself (`Known`, `Unknown`, or `For Review`) with or without revealing the reference answer first, so that I honestly check my recall.
3. As a Guest or User, I want to practice quiz-enabled public topics in `Quiz` mode with shuffled answer options and the ability to skip, so that I verify my knowledge objectively (`correct = Known`, `incorrect = Unknown` with explanation shown) without memorizing option positions.
4. As a Guest or User, I want a `Session Result` summary showing `Known`, `Unknown`, `For Review`, and `Skipped` counts with `Skipped` excluded from the session percentage, so that I immediately see what needs review.
5. As a User, I want to register, confirm my email with a `Verification link` sent to me (which logs me in), and log in later with my email and password, so that my email is proven to be mine, my progress persists across sessions, the Dashboard displays per-topic `Reviewed` counts, `Readiness` percentages, and suggested lowest-readiness topics, session queues prioritize `For Review` and `Unknown` before `New` and `Known`, and statuses automatically decay (`Known` → `For Review` after 14 days and → `Unknown` after 30 days from the same answer; manual `For Review` → `Unknown` after 30 days from the mark).
6. As a Guest or User, I want to switch the interface and public questions between Ukrainian (`uk`) and English (`en`), so that I can prepare in the language of my target interview.

## 4. Scope

### In scope (MVP)

- Public bilingual (`uk`, `en`) question bank grouped by `Topic`, seeded from `data/seed.json` (no public editing UI in MVP).
- Per-topic gradual quiz rollout (`quizEnabled`): topics without quiz options remain available for `Self-Check` and display `"Quiz is still in development"` (`"Квіз ще в розробці"` in `uk`) so Quiz cannot be started on unready topics. In `Quiz` mode, Topics with `quizEnabled: false` cannot be selected (their checkbox is disabled and labeled `"Quiz is still in development"`), so a Quiz `Session` never mixes quiz-enabled and quiz-disabled Topics.
- Simple authentication (`email` + `password` register, login, logout; email verification by link; no password reset or OAuth).
- Email verification flow: registration sends an email with a `Verification link` and does not log the User in; the account is an `Unverified account` until the link is clicked, and login is refused until then. Clicking a valid `Verification link` verifies the email and logs the User in at once. The User can request a new email with a "Resend email" button (limited). A `Verification link` is valid for 24 hours, works once, and is replaced by every new email. Registering again with an email that is not verified replaces the password and sends a new email, so an email address is never blocked. Seeded accounts (test user, admin) are verified. Limits (fixed values in the code, not configurable; see section 6): one request to send an email per 60 seconds, at most 5 requests per hour per email address and per IP address. The limits count the requests to register or to "Resend email", not only the emails actually sent, so an email that is not registered or is already verified gets the same answer as any other. A request is not counted towards these limits when it ends with an email sending error (network or provider error), with the daily cap error, or when it is itself refused by a limit ("too many attempts"); so after a failed send the User can click "Resend email" at once. Requests with any other outcome (a sent email, "email already registered", an email that is not registered or is already verified) are counted. Requests refused by input validation are not counted.
- Global daily cap on verification emails: the whole application sends at most a configurable number of verification emails in any 24 hours (default 250, below the daily limit of the email provider). The 24 hours are a rolling interval counted back from the moment of the request, like in the decay rule; time zones are not used. When the cap is reached, registration and "Resend email" send nothing and change nothing, and the User sees a clear error in the interface language ("emails cannot be sent now, try again later"). The daily cap is the only configurable value of the email verification flow.
- Login limits (fixed values in the code): at most 5 failed login attempts per 15 minutes for the same email and IP address, and at most 3 "email is not verified" refusals per 15 minutes for the same email and IP address. A refusal "email is not verified" also counts as a failed login attempt. When the email is verified by the link, both counters for that email and the IP address of the verification request are cleared; counters of other IP addresses expire by themselves within 15 minutes.
- Dashboard (dark theme with blue accents and stat cards):
  - For **Guest**: public Topic cards with total question counts, quiz availability state, and topic selection checkboxes.
  - For **User**: all Guest elements plus per-topic `Reviewed` count (questions with status other than `New`), `Readiness` percentage (`Known / total in Topic`), and top 3 suggested topics with lowest `Readiness` (including `0%`).
- Training setup: select one or more Topics, choose `Self-Check` or `Quiz` mode, and adjust question count via slider (`1..available`) with automatic `Easy` (25% of `available`), `Medium` (50%), `Hard` (75%) and `All` (100%) preset state and disabling of presets that add nothing to the choice.
- Session queue priority for signed-in Users: `For Review` and `Unknown` first, then `New` (never answered), then `Known` last, with no duplicates in a Session.
- `Self-Check` mode (skip leaves saved status unchanged, reveal answer, grade `Known` / `Unknown` / `For Review`) and `Quiz` mode (shuffled options per quiz, skip leaves saved status unchanged, immediate check + explanation on wrong answer).
- `Session Result` summary (`Known`, `Unknown`, `For Review`, `Skipped`; percentage = `Known / (total in Session - Skipped)`).
- Two-stage automatic status decay for registered Users (configurable `KNOWLEDGE_TTL_DAYS=14`, `REVIEW_TTL_DAYS=30`):
  - `Known` → `For Review` after 14 days without re-confirmation (lowering Topic `Readiness`).
  - `Known` → `Unknown` after 30 days from the same `Known` answer without re-confirmation (the 30 days are not restarted when it becomes `For Review`).
  - `For Review` marked manually → `Unknown` after 30 days from the mark.
- Full Ukrainian and English UI + public question switching.
- Profile page for a User: the email, the interface language and log out, as in the design draft.

### Training history

- A finished Session of a User is saved with its date, mode, Topics and the `Known` / `Unknown` / `For Review` / `Skipped` counts. A Session that was closed without finishing is not saved. Guests have no history.
- The History page lists them newest first. A User can delete one entry or clear the whole history; question statuses and `Readiness` do not change.
- Entries are kept for 30 days.

### Analytics

- Only an Admin sees Analytics: a Guest is refused with `401`, a User with `403`.
- `Total users` and `Topic popularity` are defined in the glossary. Unverified accounts, Admins and the seeded test user are not counted.
- Topics are listed from the most to the least popular; a Topic nobody practiced shows `0`.

### Out of scope

- Personal `Collection` decks and file import (`md`, `txt`) with fuzzy duplicate detection: see [docs/features/personal-collections-import.md](features/personal-collections-import.md).
- User requests to add questions to public Topics: see [docs/features/public-question-requests.md](features/public-question-requests.md).
- Question freshness for public Questions: technology version, primary sources, verified date and revision history: see [docs/features/question-freshness.md](features/question-freshness.md).
- Admin tools: reviewing User-submitted questions (approve / reject): see [docs/features/public-question-requests.md](features/public-question-requests.md).
- `pdf` and `docx` file parsing: see [docs/features/import-pdf-docx.md](features/import-pdf-docx.md).
- Mixed mode (`Self-Check` + `Quiz` combined in one session): see [docs/features/mixed-mode.md](features/mixed-mode.md).
- Saving Guest progress in `localStorage` across sessions or merging it on registration: see [docs/features/guest-progress-sync.md](features/guest-progress-sync.md).
- Password reset, OAuth (social login) and changing the email address of an account.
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
- Given every question in the Session was skipped, then a dash and the text `"No answers"` are shown instead of a percentage.
- Given I press the Finish button before answering anything, then the same dash and `"No answers"` are shown.
- Given I press the Finish button before the last question, then I see the `Session Result` for the answers given so far; questions not yet shown are not counted in `total in Session`. Example: 20 questions, 5 shown and answered, 3 `Known` gives 60%.
- Given a question is shown and I took no action on it, when I press the Finish button, then it is counted as `Skipped` and its saved status does not change.
- Given I close the tab in the middle of a Session, then the statuses already saved stay saved and no `Session Result` is shown.

### Story 5: Account, progress, decay

- Given a valid email that is not registered and a password of 8 to 128 characters, when I register, then an `Unverified account` is created, an email with a `Verification link` is sent to that address, I am not logged in, and I see a message that the email was sent and a "Resend email" button.
- Given sending the email fails (network or provider error), when I register, then I see an error message in the interface language, I am not logged in, this request does not count towards the limits of 60 seconds and of 5 per hour, and I can request the email again with "Resend email" immediately.
- Given the email is registered and verified, when I register, then I see an error, no second account is created and the existing password does not change. Given the password is shorter than 8 characters, then I see a validation error.
- Given the email is not a valid email address, when I register, then I see a validation error.
- Given the email is registered but not verified and the password is valid, when I register, then the password of the account is replaced with the new one, a new email is sent, the previous `Verification link` stops working, I am not logged in, and I see the same message as after a first registration (no "email already registered" error).
- Given I click a `Verification link` that was sent less than 24 hours ago, was not used and is from the latest email, when the page opens, then the email is marked as verified, I am logged in automatically, and I see the Dashboard as a User with a confirmation in the interface language that the email is verified.
- Given a `Verification link` was sent 23 hours 59 minutes ago, then it works; at 24 hours it does not work. A day is a 24-hour interval from the moment the email was sent.
- Given a `Verification link` is expired, was already used (even if the account is verified), was replaced by a newer email, or was changed, when I click it, then I see a clear error in the interface language that the link no longer works, a way to request a new email, I am not logged in, and nothing changes in any account.
- Given a registered email with the correct password and a verified email, when I log in, then I am logged in and see the Dashboard as a User.
- Given an `Unverified account` and the correct password, when I log in, then I am not logged in, I see a clear "email is not verified" error in the interface language with a "Resend email" button, and this refusal counts as a failed login attempt (for the limit of 5 failed attempts and for the limit of 3 "email is not verified" refusals below).
- Given a wrong email or a wrong password, when I log in, then I see the same generic error in both cases (also for an `Unverified account` with a wrong password).
- Given I click "Resend email" for an `Unverified account`, when the limits allow, then a new email is sent, the previous `Verification link` stops working and I see a confirmation.
- Given I click "Resend email" for an email that is not registered or is already verified, then I see the same confirmation as above and no email is sent, so the answer does not show which emails are registered. The request still counts towards the limits below.
- Given I made a counted request to send an email for an address (registration or "Resend email") less than 60 seconds ago, when I click "Resend email" for the same address, then no email is sent and I see a "too many attempts" message in the interface language. This applies in the same way to an address that is not registered or is already verified.
- Given I made 5 counted requests to send the email for the same email address within the last hour, or 5 counted requests from the same IP address within the last hour, when I make a sixth request, then no email is sent and I see a "too many attempts" message in the interface language. Counted requests are first registration, registration again and "Resend email" that ended in a sent email, in "email already registered", or for an email that is not registered or is already verified. Requests that ended with an email sending error, with the daily cap error, or that were refused by a limit ("too many attempts") are not counted.
- Given a registration or resend request ended with a sending error, when I click "Resend email" immediately, then the request is processed (not refused for the 60-second limit).
- Given a registration or resend request ended with a sending error or with the daily cap error, then that request does not count towards the limits of 60 seconds, 5 per hour per email address and 5 per hour per IP address, and the same applies to a request refused by a limit ("too many attempts").
- Given the limit window has ended, when I request an email again, then the request is checked normally.
- Given the application has already sent the configured maximum number of verification emails in the last 24 hours (default 250), when I register or click "Resend email", then no email is sent, nothing changes (no account is created, no password is replaced, no `Verification link` is replaced), and I see an error in the interface language that emails cannot be sent now and I should try again later. The error is the same for any email address, so it does not show which emails are registered. This request does not count towards the limits of 60 seconds and of 5 per hour, so I can request the email again immediately (when the cap allows).
- Given the daily cap has been reached, when the oldest emails leave the 24-hour window and fewer verification emails than the cap were sent in the last 24 hours, then registration and "Resend email" work normally again.
- Given the daily cap is changed in the configuration (for example to 10), then the application sends at most that number of verification emails in any 24 hours. The limits of 60 seconds, 5 per hour, 5 failed logins, 3 "email is not verified" refusals and 24 hours are not configurable.
- Given the seeded test user and admin accounts, when I log in with their configured credentials, then I am logged in without any email verification.
- Given I made 5 failed login attempts with the same email from the same IP address within 15 minutes, when I try to log in again, then the attempt is refused with a "too many attempts" message in the interface language, even if the password is correct.
- Given I made 3 login attempts with the correct password for the same `Unverified account` (refused with "email is not verified") from the same IP address within 15 minutes, when I try to log in again, then the attempt is refused with a "too many attempts" message in the interface language, even if the password is correct.
- Given failed login attempts (wrong password) and "email is not verified" refusals for the same email from the same IP address within 15 minutes add up to 5, when I try to log in again, then the attempt is refused with a "too many attempts" message in the interface language. Example: 3 wrong passwords and 2 "email is not verified" refusals.
- Given 2 "email is not verified" refusals within 15 minutes, when I log in again with the correct password, then I still see the "email is not verified" error (not "too many attempts").
- Given the 15-minute limit window has ended, when I try to log in again, then the attempt is checked normally (this applies to the limit of 5 and to the limit of 3). Successful logins are not counted towards the limits.
- Given I was refused 3 times with "email is not verified" for the same email from one IP address within 15 minutes, when I verify the email by the `Verification link` from the same IP address, log out and log in again within the same 15 minutes, then the login is checked normally and is not refused with "too many attempts". The same applies to a User who had 5 failed login attempts (counter of 5) for that email and IP address.
- Given I was refused for the same email from another IP address than the one that opened the `Verification link`, when I log in from that other IP address within the same 15 minutes, then the counters of that IP address are not cleared and still apply until they expire by themselves (at most 15 minutes).
- Given I am logged in, when I log out, then I see the Dashboard as a Guest and requests for User data are refused.
- Given I am a Guest, when I open the Dashboard, then I see no `Reviewed` counts, no `Readiness` percentages and no suggested Topics.
- Given I am a User, when I open the Dashboard, then I see `Reviewed` and `Readiness` for every Topic and the suggested Topics: the Topics are sorted by `Readiness` in ascending order (including `0%`), Topics with equal `Readiness` are sorted by Topic name in alphabetical order, using the Topic name in the current interface language and compared case-insensitively using the locale collation of the interface language (for `uk`, the letters `і`, `ї`, `є` follow the Ukrainian alphabet), and the first three are shown.
- Given a Topic has 40 questions and 12 are `Known`, when one `Known` answer becomes `For Review` by decay, then the Topic `Readiness` drops from 30% to 28% (11 / 40, rounded half up).
- Given I am a User, when a Session queue is built, then `For Review` and `Unknown` questions come first (oldest status date first), then `New` questions in random order, then `Known` questions (oldest status date first), and no question appears twice. Questions with the same status date are ordered randomly.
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
| `emailVerifiedAt` | date | Empty while the account is an `Unverified account`; set when the `Verification link` is clicked. Seeded accounts have it set when they are created. |

Email verification. All values are fixed in the code and are not configurable, except the daily cap. The limits per address and per IP address count requests (registration and "Resend email"), not only the emails actually sent. A request that ends with an email sending error or with the daily cap error is not counted, and neither is a request refused by a limit itself; so after a failed send "Resend email" can be used at once.

| Rule | Value |
| --- | --- |
| `Verification link` lifetime | 24 hours from the moment the email was sent (fixed) |
| `Verification link` use | Once; only the link from the latest email works (fixed) |
| Minimum time between two counted requests to send an email to the same address | 60 seconds (fixed); a request that ended with an email sending error or the daily cap error, or was refused by a limit, is not counted |
| Maximum counted requests to send an email per hour | 5 per email address and 5 per IP address (fixed); a request that ended with an email sending error or the daily cap error, or was refused by a limit, is not counted |
| Failed login attempts (wrong password or "email is not verified") | 5 per 15 minutes per email and IP address (fixed) |
| "Email is not verified" refusals | 3 per 15 minutes per email and IP address (fixed) |
| Counters after the email is verified | The failed-login and "email is not verified" counters for that email and the IP address of the verification request are cleared (fixed) |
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
2. **Email language.** Proposed default: the interface language at the time of the request. "Resend email" from another language setting sends the email in that language.
