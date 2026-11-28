# Feature: Mixed training mode

> **Status:** planned — do not implement as part of the MVP

## Idea

One `Session` combines `Self-Check` and `Quiz`: questions from quiz-enabled `Topic`s can be shown as a `Quiz`, the rest as `Self-Check`. This allows mixing quiz-enabled and quiz-disabled `Topic`s in one run.

## User stories

1. As a Guest or User, I want to select any `Topic`s (with or without Quiz) and start one mixed Session, so that I do not have to run two separate Sessions.

## Rough acceptance criteria

- **Mode per question:** a `Question` without quiz options is always shown as `Self-Check`; a `Question` with quiz options is shown as `Quiz` (or by a rule decided before implementing, e.g. random).
- **Statuses:** each answer updates the status by the rules of its own mode.
- **Session Result:** one summary for the whole Session with the same formula as now.
- **Queue:** the same priority and no-duplicates rules as in other modes.

## What it touches

- **Logic:** session queue builder marks each item with its mode.
- **UI:** a third option "Mixed" in training setup; the question screen switches between the two layouts.

## Decisions the MVP must keep open

- `Self-Check` and `Quiz` share one question model and one status update path, so a Session can contain both.
