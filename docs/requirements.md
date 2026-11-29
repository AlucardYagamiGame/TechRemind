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
- **User:** registered user (`email` + `password`). Has all Guest capabilities, plus persistent per-question statuses (`New` by default until answered), Dashboard `Reviewed` counts and `Readiness` percentages, suggested weak topics, prioritized queues, and automatic 14-day / 30-day status expiration.
- **Admin:** seeded account with role `admin`. In MVP it has the same capabilities as a User; admin tools are out of scope.

## 3. User stories

1. As a Guest or User, I want to browse public `Topic` cards, see total question counts and whether `Quiz` is enabled (`"Quiz is still in development"` when unavailable), select topics, set question count via slider (`Easy <= 20`, `Medium 21–50`, `Hard >= 51`), and start a `Self-Check` or `Quiz` `Session`, so that I can practice immediately at the right volume.
2. As a Guest or User, I want to practice in `Self-Check` mode where I can skip a question without changing its status or reveal the reference answer and rate myself (`Known`, `Unknown`, or `For Review`), so that I honestly check my recall before seeing the answer.
3. As a Guest or User, I want to practice quiz-enabled public topics in `Quiz` mode with shuffled answer options and the ability to skip, so that I verify my knowledge objectively (`correct = Known`, `incorrect = Unknown` with explanation shown) without memorizing option positions.
4. As a Guest or User, I want a `Session Result` summary showing `Known`, `Unknown`, `For Review`, and `Skipped` counts with `Skipped` excluded from the session percentage, so that I immediately see what needs review.
5. As a User, I want to register and log in so that my progress persists across sessions, the Dashboard displays per-topic `Reviewed` counts, `Readiness` percentages, and suggested lowest-readiness topics, session queues prioritize `For Review` and `Unknown` before `New` and `Known`, and statuses automatically decay (`Known` → `For Review` after 14 days and → `Unknown` after 30 days from the same answer; manual `For Review` → `Unknown` after 30 days from the mark).
6. As a Guest or User, I want to switch the interface and public questions between Ukrainian (`uk`) and English (`en`), so that I can prepare in the language of my target interview.

## 4. Scope

### In scope (MVP)

- Public bilingual (`uk`, `en`) question bank grouped by `Topic`, seeded from `data/seed.json` (no public editing UI in MVP).
- Per-topic gradual quiz rollout (`quizEnabled`): topics without quiz options remain available for `Self-Check` and display `"Quiz is still in development"` (`"Квіз ще в розробці"` in `uk`) so Quiz cannot be started on unready topics. In `Quiz` mode, Topics with `quizEnabled: false` cannot be selected (their checkbox is disabled and labeled `"Quiz is still in development"`), so a Quiz `Session` never mixes quiz-enabled and quiz-disabled Topics.
- Simple authentication (`email` + `password` register, login, logout; no email verification, password reset, or OAuth).
- Dashboard (dark theme with blue accents and stat cards):
  - For **Guest**: public Topic cards with total question counts, quiz availability state, and topic selection checkboxes.
  - For **User**: all Guest elements plus per-topic `Reviewed` count (questions with status other than `New`), `Readiness` percentage (`Known / total in Topic`), and top 3 suggested topics with lowest `Readiness` (including `0%`).
- Training setup: select one or more Topics, choose `Self-Check` or `Quiz` mode, and adjust question count via slider (`1..available`) with automatic `Easy` (`<= 20`), `Medium` (`21..50`), and `Hard` (`>= 51`) preset state and disabling of presets that exceed `available`.
- Session queue priority for signed-in Users: `For Review` and `Unknown` first, then `New` (never answered), then `Known` last, with no duplicates in a Session.
- `Self-Check` mode (skip leaves saved status unchanged, reveal answer, grade `Known` / `Unknown` / `For Review`) and `Quiz` mode (shuffled options per quiz, skip leaves saved status unchanged, immediate check + explanation on wrong answer).
- `Session Result` summary (`Known`, `Unknown`, `For Review`, `Skipped`; percentage = `Known / (total in Session - Skipped)`).
- Two-stage automatic status decay for registered Users (configurable `KNOWLEDGE_TTL_DAYS=14`, `REVIEW_TTL_DAYS=30`):
  - `Known` → `For Review` after 14 days without re-confirmation (lowering Topic `Readiness`).
  - `Known` → `Unknown` after 30 days from the same `Known` answer without re-confirmation (the 30 days are not restarted when it becomes `For Review`).
  - `For Review` marked manually → `Unknown` after 30 days from the mark.
- Full Ukrainian and English UI + public question switching.

### Out of scope

- Personal `Collection` decks and file import (`md`, `txt`) with fuzzy duplicate detection: see [docs/features/personal-collections-import.md](features/personal-collections-import.md).
- User requests to add questions to public Topics: see [docs/features/public-question-requests.md](features/public-question-requests.md).
- Question freshness for public Questions: technology version, primary sources, verified date and revision history: see [docs/features/question-freshness.md](features/question-freshness.md).
- Admin tools: reviewing User-submitted questions (approve / reject), topic popularity (number of Users per Topic) and total number of Users: see [docs/features/admin-statistics.md](features/admin-statistics.md) and [docs/features/public-question-requests.md](features/public-question-requests.md).
- Training history for Users: one line per Session (date, all selected Topics, total `Known` / `Unknown` / `Skipped`), newest first, can be cleared manually, auto-deleted after 30 days: see [docs/features/training-history.md](features/training-history.md).
- `pdf` and `docx` file parsing: see [docs/features/import-pdf-docx.md](features/import-pdf-docx.md).
- Mixed mode (`Self-Check` + `Quiz` combined in one session): see [docs/features/mixed-mode.md](features/mixed-mode.md).
- Saving Guest progress in `localStorage` across sessions or merging it on registration: see [docs/features/guest-progress-sync.md](features/guest-progress-sync.md).
- AI/LLM answer evaluation, embeddings, or AI-generated questions at runtime.

## 5. Acceptance criteria

### Story 1: Dashboard, topic selection, volume, start

- Given I open the Dashboard as a Guest or User, when it loads, then I see a card for every `Topic` with its total question count and Quiz state (`"Quiz is still in development"` when `quizEnabled` is `false`).
- Given I open the Dashboard, when I look at the training mode, then `Self-Check` is selected by default.
- Given the mode is `Self-Check`, when I look at the Topics, then every Topic can be selected.
- Given the mode is `Quiz`, when I look at the Topics, then Topics with `quizEnabled: false` are disabled and labeled `"Quiz is still in development"`.
- Given a Topic with `quizEnabled: false` is selected in `Self-Check`, when I switch to `Quiz`, then that Topic is unselected and a message tells me why.
- Given the selected Topics have `available` questions, when I move the slider, then the range is `1..available`, the `Difficulty Preset` (`Easy`, `Medium`, `Hard`) matches the value, and presets above `available` are disabled.
- Given I selected one or more Topics, when the slider appears, then its starting value is `min(20, available)`.
- Given the slider value is larger than `available` after I unselect a Topic, then the slider value is set to the new `available`.
- Given a Difficulty Preset is enabled, when I click it, then the slider is set to `min(20, available)` for `Easy`, `min(50, available)` for `Medium` and `available` for `Hard`.
- Given no Topic is selected, when I look at the start button, then it is disabled.

### Story 2: Self-Check

- Given a question is shown, when I skip it, then its saved status does not change and the next question is shown.
- Given a question is shown, when I reveal the answer and rate it `Known`, `Unknown` or `For Review`, then for a User the status and its date are saved immediately, and for a Guest nothing is saved.
- Given I revealed the answer but did not rate it, when I move to the next question or press the Finish button, then the question is counted as `Skipped` and its saved status does not change.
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

- Given a valid email and a password of 8 to 128 characters, when I register, then my account is created and I am logged in.
- Given the email is already registered, when I register, then I see an error and no second account is created. Given the password is shorter than 8 characters, then I see a validation error.
- Given the email is not a valid email address, when I register, then I see a validation error.
- Given a registered email and the correct password, when I log in, then I am logged in and see the Dashboard as a User.
- Given a wrong email or a wrong password, when I log in, then I see the same generic error in both cases.
- Given I made 5 failed login attempts with the same email from the same IP address within 15 minutes, when I try to log in again, then the attempt is refused with a "too many attempts" message in the interface language, even if the password is correct.
- Given the 15-minute limit window has ended, when I try to log in again, then the attempt is checked normally. Successful logins are not counted towards the limit.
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

None at the moment.
