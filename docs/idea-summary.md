# TechRemind — idea summary

> Status: agreed idea summary (Step 2). The base files are recorded in `docs/requirements.md`, `docs/glossary.md`, `docs/features/personal-collections-import.md` and `data/seed.json`.
> The name is provisional.

## What it is

A trainer for preparing for technical interviews and tech checks. Questions are grouped by topic (JavaScript, React, SQL, etc.). The application saves progress and honestly shows how ready a person is in each topic. There is no AI at its core.

This is a portfolio project, so it will be used by different people, not only by its author.

## Roles

| Role | What it can do |
| --- | --- |
| **Guest** | Practices on public questions. Sees only the result of the current Session (no saved progress, no readiness Dashboard, no personal suggestions). Cannot create personal Collections. |
| **User** | Everything a Guest can, plus: progress is saved in the account, the readiness Dashboard works, weak Topics are suggested, and knowledge decays (`14` → `30` days). *(Next feature: personal Collections with file import. Future: requests to change public questions.)* |
| **Admin** | *(Outside the MVP and the next feature)* Reviews and approves requests to change public questions. |

## Questions

- Public questions are stored in the database, grouped by Topic (in the MVP they are filled from `data/seed.json`).
- Public questions have two languages: Ukrainian and English.
- Every question has a ready answer from the database. The user does not type an answer.
- **Gradual Quiz rollout per Topic (`quizEnabled`):** not every Topic has Quiz options ready right away. If Quiz for a Topic is not prepared yet (`quizEnabled: false`), the Topic stays available in `Self-Check` mode, and Quiz shows the status `"Quiz is still in development"` (`"Квіз ще в розробці"` in `uk`); Quiz cannot be started on such Topics.
- Personal Collections *(next feature)* belong only to their User, do not go into the public database, and are practiced only in `Self-Check` mode.

## Training

### Choice before the start

- **Topics:** a checkbox on the Topic block on the Dashboard, or a choice from the suggested Topics (for a signed-in User, the 3 Topics with the lowest `Readiness`, including Topics at `0%`).
- **Mode:** before the start one of two modes is chosen: `Self-Check` or `Quiz` (mixed mode is out of the MVP). In `Quiz` mode, Topics with Quiz disabled cannot be selected: the checkbox is disabled and marked `"Quiz is still in development"` (`"Квіз ще в розробці"` in `uk`). So a Quiz never mixes Topics with Quiz enabled and disabled.
- **Question count and Difficulty Presets:**
  - The slider lets the user choose a count from `1` to the actual number of available questions in the selected Topics (`available`).
  - The preset adjusts automatically to the number `N` on the slider (and the other way round: the preset buttons set the matching value if there are enough questions):
    - **Easy:** `N <= 20` (always available; if the Topic has 16 questions, the maximum is 16).
    - **Medium:** `21 <= N <= 50` (the preset button is unavailable if `available < 21`).
    - **Hard:** `N >= 51` (the preset button is unavailable if `available < 51`; if the Topic has, for example, 112 questions, the slider goes up to 112).
- **Priority for choosing questions for a Session (no repeats):**
  1. `For Review` and `Unknown`
  2. `New` (questions the user has never answered)
  3. `Known` (last, to reach the chosen count).

### `Self-Check` mode

1. A question is shown.
2. The question can be **skipped** without opening the answer (the previous saved status does not change: `New` stays `New`, `Known` stays `Known`).
3. Or the user opens the ready answer and rates themselves: **`Known` / `Unknown` / `For Review`**.

### `Quiz` mode

- Works for public Topics where Quiz is enabled and answer options exist.
- Questions and answer options are shuffled for every new Quiz.
- A Quiz question can also be **skipped** (the previous status does not change).
- A correct answer sets the status **`Known`** (starts the 14-day countdown); a wrong answer sets **`Unknown`** (and shows the correct option and the explanation, if there is one).

### `Session Result`

- Separate counters are shown: green for **`Known`**, red for **`Unknown`**, separate for **`For Review`**, separate for **`Skipped`**.
- **Session percentage formula:** `Known / (total questions in the Session − Skipped) × 100%`.
  - `Skipped` questions are **not** in the denominator, while `For Review` and `Unknown` questions **are** in the denominator and not in the numerator.
  - Example: 20 questions, 4 `Skipped` → 16 active; of them 10 `Known` → `10 / 16 = 63%`.

## Dashboard

- Style: dark background, blue accents, cards with numbers (reference: the Jobico dashboard).
- For a signed-in User, a large block for every Topic: name, total number of questions in the Topic, **a separate counter of viewed/completed questions (`Reviewed`)** (to see new questions in the database or incomplete coverage after `Easy`), readiness percentage (`Readiness`), Quiz status (available or `"Quiz is still in development"`), a checkbox to select the Topic for training.
- For a Guest, a catalog of public Topics with the number of questions, Quiz availability status and training selection (no saved progress, no percentages and no personal suggestions).
- **`Reviewed`:** the number of questions in a Topic that already have a status other than `New` (the user answered at least once in any mode: `Known`, `Unknown` or `For Review`). Skipping does not move a question from `New` to `Reviewed`.
- **Topic `Readiness`:** `Known / all questions in the Topic × 100%`. Questions with the status `New`, `For Review` or `Unknown` are not in the numerator.
  - Example: a Topic has 40 questions, 20 are `Reviewed`, 12 of them `Known` → the Topic is `30%` ready.

## Knowledge decay (the 14 + 30 days rule)

Works only for users with an account:
1. **After 14 days** (`KNOWLEDGE_TTL_DAYS=14`) from a **`Known`** answer, the question automatically becomes **`For Review`**, and the Topic `Readiness` drops.
2. **After 30 days** (`REVIEW_TTL_DAYS=30`) from the same **`Known`** answer without re-confirmation, the question automatically becomes **`Unknown`**. The countdown is not restarted when the question becomes `For Review`. If `For Review` was set manually, the question becomes `Unknown` 30 days after that mark.
3. A new **`Known`** answer starts the cycle again (14 days to `For Review`, 30 days to `Unknown`, both from this answer). A new **`For Review`** mark restarts the 30-day countdown.

## Languages

The interface and public questions are in Ukrainian and English.

## MVP, next feature and future

- **MVP:** public database (`data/seed.json`) with Quiz enabled per Topic (`"Quiz is still in development"` for Topics without Quiz), simple registration and login (`email + password`), both training modes, `Session Result`, Dashboard (`Reviewed` counter, `Readiness` %, suggested Topics for a User), the `14` → `30` days decay rule, two languages (`uk`, `en`).
- **Next feature (`docs/features/personal-collections-import.md`):** personal Collections for a User, with questions added one by one or imported from `md`/`txt` and a search for similar duplicates (the person decides "add or skip").
- **Outside the MVP and the next feature (Out of scope):** requests to change public questions and the Admin panel, `pdf`/`docx` import, mixed training mode, AI duplicate search or AI evaluation.
