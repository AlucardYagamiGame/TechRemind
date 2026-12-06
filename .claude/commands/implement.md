---
description: Implement a feature or the approved plan. Usage /implement [feature, plan step, or nothing to use the approved plan]
disable-model-invocation: true
---

Implement the following:

$ARGUMENTS

If the text above is empty, implement the next unfinished step of the most recent plan that was approved in this conversation. If there is no plan in this conversation and no description above, ask me what to implement and stop.

Follow these steps:

1. **Read first.** Read `AGENTS.md`, the relevant parts of `docs/requirements.md` and `docs/architecture/`, the plan (if there is one), and the code you will change. If the request contradicts the requirements or the plan, stop and ask before writing code.
2. **Implement in small steps.** Make the smallest change that fully delivers the feature. Follow the existing code style and conventions from `AGENTS.md`. Do not add dependencies, abstractions or features that were not requested.
3. **Who edits.** By default, make the changes yourself; use the `backend` or `frontend` subagent only if I ask. If you are the `lead` role, you cannot edit files, so every change, even a small one, goes to a role: `backend` (Express API in `apps/api`) or `frontend` (React UI in `apps/web`). If a change needs a file that no role may edit (for example in `e2e/` or the repository root), tell me instead of skipping it. In both cases do the backend first when the frontend depends on a new endpoint, and give any subagent the exact API contract (method, path, request and response shape).
4. **Test.** Add or update unit tests for the new behaviour (success, error and edge cases). Add or extend a Playwright test in `e2e/` when the feature is an important user flow across frontend and backend.
5. **Document.** If you made a significant design decision (new endpoint group, data model, storage, new dependency, new folder structure), update `docs/architecture/`.
6. **Verify.** After the changes are made, run `git status` and `git diff --stat`; if roles made changes, compare them with their reports. Then ask the `verifier` subagent to run the format check, lint, typecheck, tests and build, and `test:e2e` if a user flow changed. If a check fails, show me the failure and how to fix it (as `lead`, which role should do it); after the fix, ask `verifier` again.
7. **Summarize.** Report:
   - what was implemented and which acceptance criteria are met,
   - the changes, reported as "Reviewable changes" in `AGENTS.md` says,
   - each check `verifier` ran with its real result (PASS/FAIL), and checks not run with the reason,
   - anything incomplete, known problems, and suggested next steps.

Never claim a check passed unless `verifier` ran it in this session. Do not commit or push; I will review and commit the changes myself.
