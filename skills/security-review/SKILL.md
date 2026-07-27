---
name: security-review
description: Use when implementing authentication, handling user input/file uploads, creating API endpoints, working with secrets, or building payment features. Suggested automatically by pre-edit-skill-router when editing a file with a security-sensitive path (auth, payment, credential, token, etc.).
license: MIT
---

# Security Review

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
- [ ] A login endpoint that verifies credentials actually issues a session/token on success — checking a password and returning user data without establishing a session is not a finished login.
- [ ] Login and other credential-checking endpoints are rate-limited or lock out after repeated failures, to resist brute-force/credential-stuffing.
- [ ] Endpoints that take a resource ID (`/orders/:id`, `/users/:id/invoices`) check the record belongs to the requesting user/tenant, not just that *some* user is authenticated — this is IDOR, the most common access-control bug.
- [ ] Bulk update/create endpoints don't blindly assign client-supplied fields onto a model (mass assignment) — role, `isAdmin`, `ownerId`, price, etc. must never come from the request body unless explicitly allowlisted.

**Cryptography**
- [ ] Passwords are hashed with bcrypt/scrypt/argon2 — never MD5, SHA-1, or unsalted SHA-256.
- [ ] Session IDs, password-reset tokens, and API keys are generated with a CSPRNG (`crypto.randomBytes`, `secrets.token_urlsafe`, etc.), never `Math.random()` or a predictable counter.
- [ ] Password/token comparisons use a constant-time function, not `===`/`==` (timing attack).

**Injection beyond SQL**
- [ ] Shell/`exec`/subprocess calls never interpolate user input directly into a command string — use argument arrays or a vetted escaping function.
- [ ] File paths built from user input are resolved and checked against an allowed base directory (path traversal — `../../etc/passwd`).
- [ ] Deserialization of user-supplied data uses a safe format (JSON) or a safe-mode parser — never `pickle.loads`, `yaml.load` (unsafe loader), or native deserialization on untrusted input.
- [ ] User input interpolated into templates uses the templating engine's own escaping, never string-built templates passed to a template-injection-prone `eval`/`render_string`.

**CSRF / CORS**
- [ ] State-changing endpoints using cookie-based sessions are protected against CSRF (SameSite=Lax/Strict cookies, or a CSRF token) — token/header-based auth (`Authorization: Bearer`) is inherently CSRF-safe and doesn't need this.
- [ ] `Access-Control-Allow-Origin` is never a wildcard (`*`) on an endpoint that also sets `Access-Control-Allow-Credentials: true`.

**Transport & headers**
- [ ] Cookies carrying session/auth state are `HttpOnly`, `Secure`, and scoped with an appropriate `SameSite`.
- [ ] Web-facing responses set baseline security headers where the framework doesn't already (CSP, `X-Content-Type-Options: nosniff`, HSTS on HTTPS).

**Output**
- [ ] User-controlled data rendered in HTML/templates is escaped (XSS).
- [ ] Error responses to clients don't leak stack traces, internal paths, or query text.

**Third-party integrations**
- [ ] Webhook/callback endpoints verify a signature, not just a shared secret in the body.
- [ ] Outbound requests to user-supplied URLs are checked against SSRF (no requests to internal/private IP ranges).

**Logging**
- [ ] Auth failures, permission denials, and other security-relevant events are logged with enough context to investigate later.
- [ ] Secrets, passwords, tokens, and full PII are never written to logs — log an identifier, not the value.

## Ties into this plugin's hooks

- `pre-edit-skill-router`'s security-sensitive path pattern (`auth`, `payment`, `credential`, `token`, etc.) suggests this skill automatically — the pattern catches the file, this skill is the actual checklist to run against it.
- `dependency-audit` covers known-CVE scanning of manifests (`npm audit` etc.) when a package manifest changes — this checklist doesn't duplicate that, it covers what a scanner can't: logic, access control, and crypto choices in the code itself.
- This is a semantic check hooks can't automate — none of the lint/format hooks in this plugin catch missing authorization checks, IDOR, or SSRF.
- Running through this checklist yourself is a single pass. For code on this path you're not fully confident in, or before merging it, escalate to `claude-code-guard-hooks:adversarial-review` — it runs this checklist as one of several independent, mutually-skeptical review lenses instead of a single self-check.
- A risk-tolerance call this checklist can't settle alone (e.g. "is this threat model acceptable for this product") is a `hitl-checkpoint` fork, not a judgment call to make silently.
