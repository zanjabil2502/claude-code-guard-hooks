---
name: documenting
description: Use when asked to write or update documentation (README, docs, comments) for existing code. Suggested automatically when a prompt asks to document something.
license: MIT
---

# Documenting

Original to this plugin (ecc has no dedicated documentation Skill - `ecc:update-docs` is a command, `ecc:documentation-lookup` is for reading library docs, not writing your own).

**Core principle:** document what a reader can't get from the code itself - the why, the non-obvious constraint, the thing that would surprise them - not what well-named identifiers already say.

## What to write

- **README**: what the project does, how to install/run it, one example. Not a feature tour.
- **Code comments**: only for a hidden constraint, a workaround for a specific bug, or behavior that would surprise a reader. If removing the comment wouldn't confuse anyone, don't write it.
- **API/interface docs**: inputs, outputs, error cases, and side effects — not a restatement of the function name.

## What NOT to do

Don't document what the code already makes obvious. Don't write a comment that will rot the moment the code changes next to it (referencing "the current fix" or "issue #123" instead of describing the invariant itself). Don't pad a README with sections nobody will read.

## Ties into this plugin's hooks

- `doc-file-warning` flags non-standard documentation file names on Write — this skill is what to actually put in the standard ones.
- Matches the same "hemat" bias as the rest of this plugin: shorter, load-bearing docs over exhaustive ones nobody reads.
