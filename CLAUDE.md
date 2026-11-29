@AGENTS.md
@docs/requirements.md
@docs/architecture/README.md
@docs/architecture/decisions.md
@docs/glossary.md

## Strict Rules
- NEVER guess or fabricate results. If you have not read a file or run a command in this turn, say "I haven't checked yet."
- NEVER ask the user to run a command or check a file if you have the tools (`Read`, `Bash`, or a subagent) to do it yourself. Except git add/commit/push: those are mine.
- Keep responses under 10 lines unless showing code. No excuses, no meta-commentary.
- For running checks (lint, typecheck, test, build), run `npm run verify` directly via `Bash` unless I explicitly invoke `/verify` or `@verifier`.
- When implementing features, follow `/plan-feature` -> `/implement` -> `/verify` strictly and never move to the next step without my explicit approval.
