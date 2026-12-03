# Feature: Training history

> **Status:** in progress since 2026-12-03 (backend done, page not built); the rules are in `docs/requirements.md`

## Idea

A `User` sees a list of past training `Session`s: one line per `Session` with the date, all selected `Topic`s and totals. History can be cleared by hand and is deleted automatically after 30 days.

## User stories

1. As a User, I want to see my past Sessions (date, Topics, mode, `Known` / `Unknown` / `For Review` / `Skipped` totals, Session Result), newest first, so that I can see my practice rhythm.
2. As a User, I want to clear my training history, so that I control my data.

## Rough acceptance criteria

- **Saving:** when a User finishes a Session, one history line is stored; an abandoned Session is not stored (or decide otherwise before implementing).
- **Order:** newest first.
- **Clear:** after "Clear history" the list is empty; question statuses and `Readiness` do not change.
- **Retention:** lines older than 30 days are not shown and are deleted on read or on the next write (no background job — Render free sleeps).
- **Guests:** a Guest has no history and no history API access (`401`).

## What it touches

- **Data:** `training_sessions` (`id`, `userId`, `mode`, `topicIds[]`, `knownCount`, `unknownCount`, `forReviewCount`, `skippedCount`, `finishedAt`).
- **API:** `POST /api/training-sessions` (on finish), `GET /api/training-sessions`, `DELETE /api/training-sessions`.
- **UI:** "History" section or page.
- **Roles:** User only.

## Decisions the MVP must keep open

- Sessions are not stored in MVP; adding this table later needs no change to existing data (already decided).
- The table name must not clash with the login table `auth_sessions`.
