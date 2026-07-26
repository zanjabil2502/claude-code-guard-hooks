---
name: exploring
description: Use before creating a new file or adding a new dependency - search for existing code/stdlib/dependencies that already solve the problem. Suggested automatically when a prompt sounds like understanding an unfamiliar codebase.
license: MIT
---

# Exploring

Adapted and merged from ecc:search-first + ecc:codebase-onboarding, condensed for this plugin.

**Core principle:** this is the practical "how" for `gateguard-fact-force`'s reuse ladder (item 2 write / item 1 edit) — that gate *asks* you to confirm no reuse exists; this skill is the checklist for actually finding out.

## Reuse ladder (check in order, stop at the first rung that holds)

1. **Existing code in this repo** — Grep for the feature/function name, its likely synonyms, and the file basename. Read what's there before assuming it doesn't exist.
2. **Stdlib** — does the language's standard library already do this?
3. **Native platform/OS feature** — `<input type="date">` over a picker library, a DB constraint over app-level validation.
4. **Already-installed dependency** — check `package.json`/`requirements.txt`/`go.mod`/`Cargo.toml` for something already pulled in that solves this.
5. Only past all four: write new code.

## Understanding an unfamiliar codebase (first time in a repo, or before a large change)

- Find entry points: `main`, server bootstrap, router definitions, `package.json` scripts.
- Map the architecture: what talks to what, where's the data layer, where's the boundary between layers.
- Note conventions already in use (naming, error handling, test structure) — match them, don't introduce new ones.
- List anything that looks unusual or fragile — surface it, don't silently work around it.

## Ties into this plugin's hooks

- `gateguard-fact-force` items 1-2 require this investigation before the first Edit/Write of a file is allowed through.
- `user-prompt-skill-router`'s `exploring` category fires this skill's suggestion when a prompt asks "how does X work" or "explore this codebase".
