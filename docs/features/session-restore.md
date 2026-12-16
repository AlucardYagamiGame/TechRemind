# Feature: The running Session survives a page reload

> **Status:** built. This replaces the earlier idea of saving Guest answers in `localStorage` and merging them on registration (dropped by the owner).

## Idea

A `Session` that is still running (`Self-Check` or `Quiz`; Guest, User and Admin alike) is kept in `sessionStorage`, so an accidental reload or F5 no longer loses the progress. `sessionStorage` lives only in one tab: closing the tab ends the Session, which matches the rule that there is no Session Result after a closed tab. Nothing is kept between visits and nothing is merged into an account.

## User stories

1. As a Guest, User or Admin in the middle of a Session, I want to press F5 and continue from the same Question, so that a reload does not break my training.
2. As a viewer who logs out or logs in as another account, I do not want to see the Session of the previous viewer.

## Rough acceptance criteria

- **Save:** while the Session is running, every change (queue, Topic names, one outcome per passed Question, the answer of the current one) is written to `sessionStorage` together with who it belongs to (`Guest` or the account id).
- **Restore:** after a reload a running Session is read back and `/session` shows the same Question.
- **Finished Session:** when a Session finishes, its stored copy is removed. A reload on `/session/result` opens the Dashboard, as now, and the history line is not saved twice.
- **Owner check:** a stored Session of another viewer is ignored and removed (same rule as the in-memory Session today).
- **Logout and login:** logging out removes the stored Session. A Guest's Session is not moved to the account after login or registration; it is dropped.
- **Failures:** `sessionStorage` that is empty, broken, full or unavailable does not break the app; the Session then works in memory only, as now.
- **Saved statuses:** a User's saved question statuses are on the server and do not depend on this feature; a Guest's answers are not saved on the server.
- **No `localStorage`, no `POST /api/progress/merge`, no merge dialog.**

## What it touches

- **Frontend:** `features/session/` only (the reducer state is written to and read from `sessionStorage`; `SessionRoot` already knows who is logged in). The language setting stays in `localStorage` as before.
- **API:** nothing.

## Decisions to record when implemented

- This replaces the rule in `docs/architecture/decisions.md` that the running Session lives only in memory and is lost on reload ("`localStorage` — would survive a reload, which the requirements do not ask for").
- `docs/requirements.md` must say that a reload keeps the running Session and a closed tab ends it.
