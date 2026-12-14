---
description: Propose how to split the current task's changes into commits, with git add and git commit commands to run by hand
argument-hint: '[what the task was]'
disable-model-invocation: true
---

Propose a commit history for the current task. Only read: never run `git add`, `git commit`, `git push` or anything else that changes the index, the history or the files. I run the commands myself.

Current branch:

!`git branch --show-current`

Changed files:

!`git status --short --untracked-files=all`

Staged files:

!`git diff --cached --stat`

Commits of this branch that are not on develop:

!`git log develop..HEAD --oneline`

Task (optional): $ARGUMENTS

1. Read `docs/git-workflow.md` for branch names, types, scopes and subject rules.
2. Read the diff of every changed file, new files included. Judge by the diff, not by the file name or by memory.
3. Decide what belongs to the current task, using the task above, the branch name, the commits of the branch and this conversation. Put only those changes into the commits. List every other changed file under "Not part of this task" with one line saying what it looks like. If you cannot tell what the task is, or whether a file belongs to it, ask me before proposing commits.
4. If the branch is `develop` or `master`, or its name does not fit the task, start with a `git switch -c <type>/<short-name>` command.
5. Split by meaning: one commit is one finished change that can be reviewed and reverted alone. Keep code together with its tests and docs. Do not split only by folder or file type. One commit is fine when the task is one change. Order the commits so that each one works on top of the previous ones.
6. If one file holds changes of two commits or of another task, say so, give `git add -p <file>` and say which parts to accept and which to refuse. If the parts cannot be separated that way, say so and propose one commit.
7. If files are already staged, say which of them do not belong to the first commit and give the `git restore --staged` command for them.

Answer in Ukrainian. For each commit give one line on what it contains, then two blocks tagged `powershell`, one command in each: `git add` with explicit paths (never `git add .` or `-A`), and `git commit -m "<type(scope): subject>" -m "<body: what and why>"`. No `Co-Authored-By` line. Do not add explanations that I did not ask for.
