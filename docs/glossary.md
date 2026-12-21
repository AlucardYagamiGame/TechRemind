# Glossary

The exact domain words of **TechRemind** and what they mean in this application. Use these exact terms in requirements, UI texts, code, and tests. If you rename a term, update it here first.

## Terms

| Term | Meaning in this app | Not to be confused with | In code |
| --- | --- | --- | --- |
| **Guest** | An unauthenticated visitor who practices public topics and sees only the current Session Result without saved progress or Readiness. | User | `'guest'` |
| **User** | An authenticated user (`email` + `password`, verified email) whose question statuses, Dashboard stats, and 14/30-day expirations are saved. | Guest, Admin, Unverified account | `User`, `'user'` |
| **Unverified account** | An account left from the earlier registration by link whose email was never confirmed. It cannot log in; completing registration with the same email verifies it and replaces its password. Registration no longer creates such accounts. Seeded accounts are never unverified. | User, Guest | `emailVerifiedAt` is empty |
| **Verification code** | The 6-digit code in the registration email. Valid 15 minutes, works once, allows 5 wrong entries, and belongs to one Registration attempt. | Session | `Verification code`, `code` |
| **Registration attempt** | One run of registration (email, code, password) started in one browser tab. It is not an account. | Session, User | `attemptId` |
| **Human check** | The Cloudflare Turnstile widget on the email and code steps of registration. A request for a Verification code is accepted only with a token that passed it; the token works once and for 5 minutes. | Verification code | `turnstileToken` |
| **Admin** | A seeded account with role `admin`; has the same capabilities as a User and also sees Analytics (moderation is out of scope). | User | `'admin'` |
| **Topic** | A public, bilingual (`uk`, `en`) category of questions seeded for all users, with a `quizEnabled` flag indicating whether Quiz mode is ready for it. | Collection | `Topic`, `quizEnabled` |
| **Collection** | A private deck of questions created and owned by a single account; every signed-in User can have them. Shown as "My topics" in the interface. Trained in Self-Check only. | Topic | `Collection`, `collections` |
| **Import file** | A `.md` or `.txt` file with Questions in one language, read in the browser and sent as text (the same text can also be pasted into the import panel); the format is in `docs/features/personal-collections-import.md`. | Seed | `content` |
| **Duplicate** | A Question of the same owner whose prompt is equal to another after normalising the text (any Collection of the owner, or an earlier item of the same Import file). It is never added. | Similar question | `duplicate_question`, `verdict: 'exact'` |
| **Missing translation** | A Question that has text in only one language (the other is empty). The client shows the other language. | Quiz not enabled | `''` in `promptUk`, `promptEn` |
| **Question** | One study item belonging to a Topic (with bilingual prompt, reference answer, and optional quiz options when Quiz is enabled). | Session | `Question` |
| **Self-Check** | Training mode where the user sees the question, optionally reveals the reference answer, and rates themselves (`Known`, `Unknown`, `For Review`) or skips. | Quiz | `'self_check'` |
| **Quiz** | Training mode for public Topics with `quizEnabled: true`, where the user picks from shuffled answer options (or skips) and gets an immediate check. | Self-Check | `'quiz'` |
| **Session** | A single training run with selected Topics, mode, non-repeating ordered queue of Questions, and recorded per-question outcomes. | Topic | `Session` |
| **Difficulty Preset** | Volume level synced with the question-count slider, a share of the available Questions: `Easy` (25%), `Medium` (50%), `Hard` (75%), `All` (100%), rounded half up, at least 1; a preset below `All` is disabled when its value is not between the previous preset and the available count. | Question difficulty | `'easy' \| 'medium' \| 'hard' \| 'all'` |
| **New** | Default initial state of a Question for a User before any non-skipped answer is recorded; excluded from `Reviewed` and `Readiness`, and placed in the queue on the same level as `For Review` and `Unknown`, before `Known`. | Unknown, Skipped | `'new'` |
| **Known** | Question status meaning the user answered confidently (or chose the right quiz option); counts toward Readiness and decays to `For Review` after 14 days (`KNOWLEDGE_TTL_DAYS`). | Reviewed, For Review | `'known'` |
| **For Review** | Question status meaning the user flagged it to revisit, or a `Known` answer expired after 14 days; becomes `Unknown` 30 days after the `Known` answer, or 30 days after a manual mark (`REVIEW_TTL_DAYS`). | Unknown, Skipped | `'for_review'` |
| **Unknown** | Question status meaning the user failed the question (in Self-Check or Quiz), or a `Known` / `For Review` item expired after 30 days; does not count toward Readiness. | New, Skipped, For Review | `'unknown'` |
| **Skipped** | Outcome when a user skips a question during a Session; excluded from Session Result denominator and leaves the Question's saved status (`New`, `Known`, `For Review`, or `Unknown`) unchanged. | New, Unknown | `'skipped'` |
| **Reviewed** | Any Question in a Topic for which the User has a status other than `New` (`Known`, `Unknown`, or `For Review`), across either mode. | Known, Readiness | `reviewedCount` |
| **Readiness** | Topic percentage on a User's Dashboard: `Known / total questions in Topic` (never includes `New`, `Unknown`, `For Review`, or `Reviewed`). | Session Result | `readinessPercent` |
| **Session Result** | Score percentage shown after finishing a Session: `Known / (total in Session - Skipped)`. | Readiness | `sessionScorePercent` |
| **Seed** | Curated public bilingual starter topics, questions, and demo user progress in `data/seed.json` (using relative `statusUpdatedDaysAgo` offsets so demo states never go stale). | Personal Collection | `seed` |
| **Dashboard** | The main page: `Topic` cards with question counts and Quiz state; for a User also `Reviewed` and `Readiness`. | Session Result | `Dashboard` |
| **Analytics** | The Admin-only page with `Total users` and `Topic popularity`. | Dashboard | `Analytics`, `/api/admin/stats` |
| **Total users** | Number of verified accounts with role `user`, without the seeded test user. | Admin, Unverified account | `totalUsers` |
| **Topic popularity** | For each Topic, the number of the accounts counted in `Total users` with at least one `Reviewed` Question in it. | Readiness | `userCount` |
