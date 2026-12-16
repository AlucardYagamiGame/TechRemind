# Git workflow

Branches, commit messages and pull requests for this repository.

## Branches

| Branch | Purpose | Rules |
| --- | --- | --- |
| `master` | Production. Render deploys it. | Receives only release PRs from `develop` and hotfixes. |
| `develop` | Integration branch. Always working. | Receives work branches through pull requests. |
| `<type>/<short-name>` | One story, fix or doc change. | Cut from `develop`. Deleted after merge. |

Branch names use the commit type as prefix, lowercase, words separated by `-`:
`feat/question-list`, `fix/login-cookie`, `docs/git-workflow`, `chore/update-deps`.

## Daily flow

```bash
git switch develop
git pull
git switch -c feat/<short-name>
# ... work, commit (Conventional Commits) ...
git push -u origin feat/<short-name>
```

1. Open a pull request into **`develop`**. The PR template is filled in automatically.
2. Title = Conventional Commit. The `PR` workflow only checks it and fails if it is invalid; it never changes the title.
3. `npm run verify` must pass.
4. **Squash and merge**: the PR title becomes the single commit on `develop`.
5. Delete the branch, then `git switch develop && git pull`.

## Keeping a branch up to date (rebase)

Update a work branch with rebase, not merge, so its history stays linear:

```bash
git fetch
git rebase origin/develop
# on conflict: fix the files, git add <file>, git rebase --continue
# to cancel:   git rebase --abort
git push --force-with-lease
```

- Rebase only your own work branches. Never rebase `develop` or `master`.
- After a rebase push with `--force-with-lease`, never plain `--force`: it refuses to overwrite commits you have not fetched.
- Rebase on `origin/develop` before opening a PR and whenever the PR shows conflicts.
- Releases `develop` → `master` keep using a merge commit.

## Release

Open a pull request **`develop` → `master`** titled `chore(release): <date or version>` and use **Create a merge commit** (not squash), so `develop` and `master` keep a common history. Render deploys `master` after the merge.

## Hotfix

1. Branch `fix/<short-name>` from `master`, open a PR into `master`, merge.
2. Bring the same fix into `develop` without merging `master` into it. Before the hotfix PR is merged, while `origin/master` is still the base of the fix:

   ```bash
   git switch -c fix/<short-name>-develop fix/<short-name>
   git fetch
   git rebase --onto origin/develop origin/master
   git push -u origin fix/<short-name>-develop
   ```

3. Open a PR into `develop` and **Squash and merge** it.

Never merge `master` into `develop` and never rebase `develop` or `master`.

## Commit messages (Conventional Commits)

```
type(scope): subject

optional body: what and why, not how

optional footer: BREAKING CHANGE: ..., Refs: docs/features/<name>.md
```

**Types**

| Type | Use for |
| --- | --- |
| `feat` | New user-visible behaviour |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `refactor` | Code change that neither fixes a bug nor adds behaviour |
| `test` | Adding or fixing tests |
| `perf` | Performance improvement |
| `build` | Build system, dependencies |
| `ci` | GitHub Actions and other CI config |
| `chore` | Maintenance that fits nowhere else (including releases) |
| `style` | Formatting only |
| `revert` | Reverts an earlier commit |

**Scopes** (optional): `web`, `api`, `e2e`, `docs`, `db`, `deps`, `release` (only in `chore(release)`).

**Subject rules:** imperative mood ("add", not "added"), lowercase start, no trailing period, at most 72 characters. Use `!` after the type or scope, or a `BREAKING CHANGE:` footer, for incompatible changes.

Examples:

```
feat(api): add register and login endpoints
fix(web): show empty state when a topic has no questions
docs: record hosting decision
test(api): cover status decay after 14 days
chore(release): 2026-12-01
```

## Pull request descriptions

The template in `.github/pull_request_template.md` is applied to every new PR. When a pull request is opened, the `PR` workflow fills two sections once: Summary from the entries the branch adds to `docs/architecture/decisions.md` (Context and Decision), Changes from the commit subjects and bodies, grouped by scope. It fills only a section that is still empty and never writes after the opening, so later commits are not added and edits made by hand stay. Write why and what in the commit body as `Why:` and `What:`. In the PR write the words out too: Summary has `**Why:**` and `**What:**`, and Changes has one `###` group per area, each with its own `**Why:**` and `**What:**`. A group without a why, or a plain list of files, is not accepted. For example:

```markdown
## Summary

**Why:** the avatar did not look like a button that opens the side panel.
**What:** a menu toggle for phones and tablets.

## Changes

### Menu button

**Why:** it was hard to find and to hit with a thumb.
**What:**
- three bars that turn into a cross when the panel is open
- a large invisible touch area on a phone
``` Fill in Related, How to test and the Checks list by hand. When an AI agent opens the PR it writes the description from the commits and the diff, following the same template and the why / what style.

Agents do not commit or push unless asked (see `AGENTS.md`).
