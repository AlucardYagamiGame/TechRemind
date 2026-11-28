# Feature: Question freshness (versions, sources, revision history)

> **Status:** planned — do not implement as part of the MVP

## Idea

A convincing answer can be outdated: it was true for an older version of React, TypeScript or another technology. TechRemind tracks not only what the `User` knows, but also whether the reference answer is still current.

Every public `Question` has a current revision with: the technology version it applies to, short criteria of a good answer, links to primary sources (official docs, specification), and the date it was last verified. When an answer changes, the old revision is kept as history. If a `User` learned a `Question` on an older revision, the app shows it and sends the `Question` back to review.

Product promise: preparation without false confidence in outdated knowledge.

## User stories

1. As a Guest or User, I want to see the technology version, primary sources and the "verified on" date after revealing an answer, so that I can trust it and read more.
2. As a User, I want a `Question` I marked `Known` on an older revision to return to `For Review` when its answer changes, so that I do not rely on outdated knowledge.
3. As a User, I want to see what changed between the revision I learned and the current one, so that I can update my answer quickly.
4. As an Admin, I want to publish a new revision of a public `Question` (new answer, version, sources, verified date) without losing the old one, so that content stays current and history stays visible.

## Rough acceptance criteria

- **Revision fields:** every public `Question` has exactly one current revision with `techVersion`, at least one `sourceUrl`, `verifiedAt`, and `answerCriteria`; a revision without a source or verified date is rejected (`400`).
- **Outdated progress:** given a User marked a `Question` `Known` on revision 1, when revision 2 is published, then the effective status of that `Question` for the User is `For Review` and it no longer counts toward `Readiness`.
- **Re-answer:** given the `Question` is `For Review` because of a new revision, when the User answers it again, then the progress points to the current revision and the 14 / 30-day countdown restarts.
- **Small edits:** a typo fix that does not change the meaning does not create a new revision and does not reset progress.
- **History:** the User can open the previous revision text and the list of changes; old revisions are read-only.

## What it touches

- **Data:** `questions` keeps the stable identity (`slug`, topic, visibility); new `question_revisions` (`id`, `questionId`, `number`, `prompt`, `answer`, `answerCriteria`, `techVersion`, `sources[]`, `verifiedAt`, `changeNote`, `createdAt`); `question_progress` gets `revisionId` (the revision the User last answered).
- **Seed:** `data/seed.json` questions get `techVersion`, `sources`, `verifiedAt`, `answerCriteria`; seeding a changed answer creates a new revision instead of overwriting.
- **Logic:** effective status = `For Review` when the User's `revisionId` is older than the current revision (in addition to the 14 / 30-day rule); `Readiness` counts only `Known` on the current revision.
- **UI:** version, sources and "verified on" under the revealed answer; an "answer updated" badge in the Session; a diff view of the old and new revision.
- **Roles:** reading for everyone; publishing revisions for Admin only (see [public-question-requests.md](public-question-requests.md)).

## Risks

- Someone must keep the content current. Without regular verification the main promise of the feature breaks.
- Deciding what is a "meaningful" change (new revision) vs a typo fix needs a clear rule.

## Decisions the MVP must keep open

- Public questions keep a stable `slug` and their progress is stored per `userId` + `questionId`, so `revisionId` can be added to progress later without a rewrite.
- Editing a question's text in `seed.json` must not delete progress (already true: questions are matched by `slug`).
