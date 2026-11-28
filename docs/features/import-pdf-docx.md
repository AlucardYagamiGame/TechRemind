# Feature: Import from PDF and DOCX

> **Status:** planned — do not implement as part of the MVP. Depends on [personal-collections-import.md](personal-collections-import.md).

## Idea

Extend personal `Collection` import with `.pdf` and `.docx` files, so a `User` can import study notes they already have in these formats. The parsed text goes through the same preview and duplicate check as `.md` / `.txt`.

## User stories

1. As a User, I want to upload a `.pdf` or `.docx` file and preview the parsed questions before saving, so that I can import my existing notes.

## Rough acceptance criteria

- **Parsing:** text is extracted from `.pdf` and `.docx` and split into question / answer pairs by the same rules as `.md` / `.txt`.
- **Errors:** a scanned PDF without text, a password-protected file, or a file over the size limit returns a clear error, nothing is saved.
- **Same pipeline:** preview, validation errors and duplicate resolution work exactly as for `.md` / `.txt`.

## What it touches

- **Engine:** text extraction libraries for PDF and DOCX (new dependencies — need approval).
- **API:** the existing import preview endpoint accepts the new file types.

## Decisions the MVP must keep open

- The import pipeline is split into "extract text" and "parse questions", so new formats only add an extractor.
