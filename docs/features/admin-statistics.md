# Feature: Admin statistics

> **Status:** being built; the rules are in [requirements.md](../requirements.md) under "Analytics"

## Idea

An `Admin` sees simple product numbers: how many `User` accounts exist and how popular each `Topic` is (how many Users practiced it). This shows which topics need more questions.

## User stories

1. As an Admin, I want to see the total number of Users, so that I know how many people use TechRemind.
2. As an Admin, I want to see for each `Topic` how many Users have at least one `Reviewed` question in it, sorted from most to least popular, so that I know where to add content first.

## Rough acceptance criteria

- **Access control:** a Guest gets `401`, a User gets `403`; only an Admin sees the statistics.
- **Total Users:** the number equals the count of accounts with role `user` (Admins, unverified accounts and the seeded test user are not counted).
- **Topic popularity:** a User counts once per `Topic`, no matter how many questions they answered there; a `Topic` with no Users shows `0`.
- **Empty state:** with no Users the page shows zeros, not an error.

## What it touches

- **Data:** no new tables; counts from `users` and `question_progress`.
- **API:** `GET /api/admin/stats`.
- **UI:** Admin page with stat cards and a `Topic` table.
- **Roles:** Admin only.

## Decisions the MVP must keep open

- Progress is stored per `userId` + `questionId` with the question's `Topic` available, so popularity is a simple query.
