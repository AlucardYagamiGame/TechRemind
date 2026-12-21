# Feature: Password reset

> **Status:** built (2026-12-21). See the decision "Password reset with the registration code system" in [decisions.md](../architecture/decisions.md).

## Idea

A User who forgot the password proves access to the mailbox with a one-time code and sets a new password.

## User stories

1. As a User who forgot my password, I want to set a new one with a code sent to my email, so that I do not lose my account and progress.

## Rough acceptance criteria

- **Request:** the answer is the same for a registered and an unregistered email.
- **Code:** the same rules as the `Verification code` of registration (15 minutes, one use, 5 wrong entries, bound to the browser tab that asked for it).
- **New password:** 8 to 128 characters; after it is set, all other sessions of the User are ended.
- **Limits:** the requests share the email limits and the daily cap of registration.

## What it touches

- **Frontend:** a "Forgot password?" link on the login page and the reset steps.
- **API:** routes under `/api/auth/` for requesting the code and setting the password.

## Decisions the MVP must keep open

- The table of registration codes can get a column for the purpose of a code.
- Zero cost: the emails count against the free limit of the email provider.
