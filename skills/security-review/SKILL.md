---
name: security-review
description: Use when implementing authentication, handling user input/file uploads, creating API endpoints, working with secrets, or building payment features. Suggested automatically by pre-edit-skill-router when editing a file with a security-sensitive path (auth, payment, credential, token, etc.).
license: MIT
---

# Security Review

Condensed from ecc:security-review (504 lines → this checklist) for this plugin.

## Checklist

**Secrets**
- [ ] No hardcoded API keys/tokens/passwords in source — env vars only.
- [ ] `.env*` (except `.env.example`) is in `.gitignore`.
- [ ] No secrets in git history (check before first commit of a file, not after).

**Input validation**
- [ ] Every external input (request body, query params, file uploads, third-party API responses) is validated against a schema before use, not just type-checked.
- [ ] File uploads: size limit and MIME/extension allowlist, not a denylist.
- [ ] SQL/query building uses parameterization, never string concatenation.

**AuthN/AuthZ**
- [ ] Every new endpoint has an explicit authorization check, not just authentication — "logged in" ≠ "allowed to do this specific action".
- [ ] Session/token expiry is enforced server-side, not trusted from the client.

**Output**
- [ ] User-controlled data rendered in HTML/templates is escaped (XSS).
- [ ] Error responses to clients don't leak stack traces, internal paths, or query text.

**Third-party integrations**
- [ ] Webhook/callback endpoints verify a signature, not just a shared secret in the body.
- [ ] Outbound requests to user-supplied URLs are checked against SSRF (no requests to internal/private IP ranges).

## Ties into this plugin's hooks

- `pre-edit-skill-router`'s security-sensitive path pattern (`auth`, `payment`, `credential`, `token`, etc.) suggests this skill automatically — the pattern catches the file, this skill is the actual checklist to run against it.
- This is a semantic check hooks can't automate — none of the lint/format hooks in this plugin catch missing authorization checks or SSRF.
