# Feature: Requests to add or change public questions

> **Status:** planned — do not implement as part of the MVP

## Idea

A `User` who finds a mistake, an outdated answer or a missing question can send a request: add a new public `Question` to a `Topic` or change an existing one. An `Admin` reviews each request and approves or rejects it. An approved change becomes a new revision of the `Question` (see [question-freshness.md](question-freshness.md)).

## User stories

1. As a User, I want to request a new public `Question` for a `Topic`, so that the bank grows with real interview questions.
2. As a User, I want to request a change to a public `Question` (wrong or outdated answer, better source), so that other users do not learn a mistake.
3. As a User, I want to see the status of my requests (`pending`, `approved`, `rejected` with a reason), so that I know what happened.
4. As an Admin, I want a list of pending requests where I can compare the current text with the proposed one and approve or reject it with a reason, so that public content stays correct.

## Rough acceptance criteria

- **Access control:** a Guest cannot send requests (`401`); only an Admin can list all requests and approve or reject them (`403` for a User).
- **Validation:** a request without a `Topic`, a prompt or an answer returns `400`; a change request must reference an existing public `Question`.
- **Approve:** approving a new-question request creates a public `Question`; approving a change request creates a new revision; the requester sees `approved`.
- **Reject:** rejecting requires a reason; the public `Question` does not change; the requester sees `rejected` and the reason.
- **No silent overwrite:** two pending requests for the same `Question` are reviewed one by one; approving one does not discard the other.

## What it touches

- **Data:** `question_requests` (`id`, `authorId`, `type`: `add` | `change`, `topicId`, `questionId` nullable, proposed `prompt` / `answer` / `sources`, `comment`, `status`, `reviewedBy`, `reviewReason`, `createdAt`, `reviewedAt`).
- **API:** `POST /api/question-requests`, `GET /api/question-requests/mine`, Admin: `GET /api/admin/question-requests`, `POST /api/admin/question-requests/:id/approve`, `POST /api/admin/question-requests/:id/reject`.
- **UI:** "Suggest a change" button on a `Question`, "Suggest a question" in a `Topic`, "My requests" page, Admin review screen with a side-by-side diff.
- **Roles:** User sends; Admin reviews.

## Decisions the MVP must keep open

- Roles `user` / `admin` are checked on the server (already decided).
- `questions` already has `visibility` and nullable `ownerId`, so a User-authored public question fits the model.
