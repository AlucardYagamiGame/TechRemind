# Feature: Personal collections and file import

> **Status:** in progress (2026-12-17), Admin only first. This file records the first version; what is not in it stays planned below.

## First version (decided 2026-12-17)

- **Access:** Admin only (`requireUser`, then `requireAdmin`); opening it to Users later removes `requireAdmin`. Limits already exist per role (see `docs/requirements.md`).
- **Duplicates:** exact match of the normalised prompt (Unicode NFKC, lowercase, backticks and double quotes removed, the typographic apostrophe made plain, whitespace collapsed, trailing `?!.:;,` removed; punctuation inside the text is kept, so `C++` and `C#` stay different), per language, among the owner's private Questions and earlier items of the same file. An exact `Duplicate` is not added unless the owner answers Yes in the "Add with duplicates?" dialog (Yes adds all items, No only the new ones, Cancel adds nothing). Similar-text matching and showing the closest match for similar items are **later**.
- **Import file** (`.md` or `.txt`, same grammar, read in the browser and sent as JSON `{ content }`, at most 100 kB, no upload dependency):

```
lang: en
## What is a closure?
A function together with its lexical scope.
Explanation: Optional explanation line.
```

  The first line is `lang: uk` or `lang: en`. Each `## ` line starts a Question; the lines after it are the answer; a line starting with `Explanation:` begins the optional explanation. A leading `# Title` line is ignored. A question line wrapped whole in `**` or `__` (such as `## **What is hoisting?**`) is unwrapped; `__` only when the text inside has a space, so `__proto__` stays as it is. Text inside a fenced code block is plain text, so a `## ` there does not start a Question. The text is plain text and never HTML.
- **Preview** `POST /api/collections/:id/import/preview` body `{ content }` writes nothing and returns `{ language, items: [{ line, prompt, answer, explanation, verdict: 'ok' | 'exact' | 'repeated_in_file' }], errors: [{ line, code }] }`. **Confirm** `POST /api/collections/:id/import/confirm` body `{ content, includeDuplicates? }` parses and checks again on the server, adds the `ok` items (with `includeDuplicates: true` also the Duplicates) in one transaction and returns `{ added, skipped }`; the client never sends parsed items.
- **Languages:** a Question may have one language only (the other is `''`). The editor adds the second language to one Question. Attaching a second-language file to existing Questions is **later**.
- **Endpoints** (all under `/api/collections`; edits use `PUT`, because the Origin check covers only POST, PUT and DELETE): `GET /`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id`, `POST /:id/questions`, `PUT /:id/questions/:questionId`, `DELETE /:id/questions/:questionId`, `POST /:id/import/preview`, `POST /:id/import/confirm`. Every query includes the owner; a question-level query also checks that the Question belongs to that Collection.
- **Prompt for AI (added 2026-12-17):** the import panel has a "Copy prompt for AI" button (`ImportPrompt`). It copies a fixed text in the interface language that asks the user's own AI for one code block in the import format, with the topic left to fill in and 20 questions by default. Nothing is sent from the site.
- **AI format cleaning (planned 2026-12-19, steps in progress):** `POST /api/collections/:id/import/clean` body `{ content }` returns `{ content, itemCount, droppedCount }`: canonical Import file text rearranged by Google Gemini Flash, called only from the "Fix the format with AI" button when the preview has errors or no items. The server checks the answer against a schema, leaves out items whose words are not taken from the source text (`isTakenFromSource`, 90% of the words), and writes the rest with `formatCollectionText`. The text then goes through the normal preview and confirm, so the AI never writes to the database. Without `GEMINI_API_KEY` the endpoint answers `503 ai_unavailable`. Pasted text and the AI fix need the text to look like questions (`looksLikeQuestions`: at least 2 non-empty lines and one line with `?`): otherwise "Load questions" sends nothing and says so, and `/clean` answers `400` without calling Gemini; uploaded files skip this check for the preview. The AI fix stays Admin only, also when the import opens to Users.
- **Generate translations (planned 2026-12-20):** `POST /api/collections/:id/translate` (no body) returns `200 { translated, skipped, duplicates: [{ prompt, language }] }`. The server picks the Questions where one language is empty (translates the question, answer and explanation from the other) or where both languages have the question but only one has an explanation (translates the explanation), sends them to DeepL API Free and, when DeepL fails or its monthly limit is used up, to Microsoft Azure Translator (free tier), in batches. Code blocks and the `Source:` line are replaced by markers before sending and put back after. A translated field over 5,000 characters is not saved (`skipped`). The rest is saved in one transaction, only where the target is still empty. After the save, the newly filled prompts are checked for Duplicates against all the owner's Questions in the same language, including other new translations, and returned in `duplicates`. Limits: at most 100,000 characters per request (`409 limit_reached`, nothing is sent) and 10 requests per hour per account. Errors: `404`, `409 limit_reached`, `429 too_many_requests`, `502 translation_failed`, `503 translation_unavailable` (no key, or both services refused). Keys: `DEEPL_API_KEY`, `AZURE_TRANSLATOR_KEY` with `AZURE_TRANSLATOR_REGION`, all optional. The web row shows "Translating…", then the counts and a notification with up to 5 duplicated questions.
- **Not in the first version:** a prompt injection check, similar duplicates, moving a Question, sharing.

## Idea

A registered `User` can create private personal `Collection` decks, add questions one by one or import a batch from `.md` or `.txt` files, and resolve potential duplicates before saving.

Before writing imported questions, the backend validates the format, normalizes the text, and searches for both exact and **similar** existing questions in the user's collections (and/or public topics). When a likely duplicate is found, the UI shows the existing match and lets the user decide: **Add anyway** or **Skip**. Personal collections are visible only to their owner and can be practiced in `Self-Check` mode (`Quiz` mode is not available for personal collections).

## User stories

1. As a User, I want to create and manage private `Collection` decks and add `Self-Check` questions one by one, so that I can practice my own interview notes alongside public topics.
2. As a User, I want to upload a `.md` or `.txt` file of questions and answers and preview parsed items with validation errors before saving, so that I can import my existing study list quickly.
3. As a User, I want the importer to detect exact and similar duplicate questions and let me choose whether to add or skip each flagged item, so that my collections stay clean without silent data loss.

## Rough acceptance criteria

- **Access control:** `Guest` requests to list, create, update, delete, or import personal `Collection` data return `401`/`403` JSON errors; one `User` can never read or modify another user's `Collection`.
- **Single-item CRUD:** `User` can create, edit, and delete a `Collection` and questions inside it; empty question prompt or empty answer returns `400`.
- **File import preview:** Uploading a valid `.md` or `.txt` file returns parsed candidate items, format errors (if any), and suspected duplicates without writing to the database yet.
- **Duplicate resolution:** Every flagged candidate shows the closest existing question text; the user selects `add` or `skip` per conflict and confirms import.
- **Training compatibility:** Personal `Collection` decks appear in the user's Dashboard and can be selected for `Self-Check` sessions (`Quiz` mode remains disabled for personal collections).

## What it touches

- **Data:** `Collection` (`id`, `ownerId`, `title`, `createdAt`, `updatedAt`), personal `Question` records linked to `collectionId` and `ownerId` (`visibility: 'private'`).
- **API:** CRUD endpoints for `/api/collections` and `/api/collections/:id/questions`, plus `/api/collections/:id/import/preview` and `/api/collections/:id/import/confirm`.
- **Engine:** Deterministic `.md`/`.txt` parser and text-similarity / fuzzy duplicate matcher (no AI required in the first version; AI similarity may be added later if simple matching is not enough).
- **UI:** "My Collections" section on the Dashboard, collection editor, file upload dropzone, and duplicate-review modal/screen.
- **Roles:** Available to authenticated `User` only.

## Decisions the MVP must keep open

- Keep `Question` ownership/visibility (`public` vs `private`, `ownerId` nullable) and deck/topic abstraction clean in the data model so personal `Collection` decks plug into the existing training `Session`, progress tracking (`New` / `Known` / `For Review` / `Unknown`), and `Readiness` calculation without a rewrite.
- Keep `Self-Check` independent of `quizOptions` and reuse the `quizEnabled: false` pattern so personal `Collection` decks naturally allow `Self-Check` without `Quiz`.
