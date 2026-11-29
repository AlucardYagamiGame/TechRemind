# Feature: Guest progress saved locally and merged on registration

> **Status:** planned — do not implement as part of the MVP

## Idea

A `Guest`'s answers are saved in the browser (`localStorage`), so progress survives a page reload. When the Guest becomes a User (after confirming the email with the `Verification link`, which logs the User in, or after logging in), the app offers to move this progress into the account.

## User stories

1. As a Guest, I want my answers to be kept in this browser between visits, so that I do not start from zero every time.
2. As a Guest who registers and confirms the email, or logs in, I want to move my local progress into my account, so that nothing I practiced is lost.

## Rough acceptance criteria

- **Local save:** a Guest's non-skipped answers are stored locally with the answer date; reading `localStorage` that is empty, broken or unavailable does not break the app.
- **Merge:** after login (including the automatic login by a `Verification link`) the User sees "Move N answers to your account?"; on confirm, for each `Question` the newer answer (by date) wins; on decline, local data is deleted.
- **Decay:** local answers follow the same 14 / 30-day rule from their own dates.
- **Security:** the server validates every merged item (existing public `Question`, valid status, date not in the future).

## What it touches

- **Frontend:** local progress store; merge dialog after login.
- **API:** `POST /api/progress/merge`.

## Decisions the MVP must keep open

- Status decay is calculated from a stored date, so imported answers with their own dates fit without special cases.
