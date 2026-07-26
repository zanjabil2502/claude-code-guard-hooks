---
name: simplicity
description: Use while writing any implementation - the strict test for scope, abstraction, and diff size. Companion to gateguard-fact-force item 5 (minimum/surgical scope).
license: MIT
---

# Simplicity

**Core principle:** the minimum code that satisfies the instruction, touching only what the instruction requires.

## The Iron Law

```
EVERY CHANGED LINE TRACES TO THE INSTRUCTION, OR IT DOESN'T SHIP
```

## Checks (all must pass)

1. **No speculative abstraction** — no interface with one implementation, no config for a value that never changes, no factory for one product.
2. **No unrelated cleanup** — don't "improve" adjacent code, comments, or formatting you weren't asked to touch.
3. **Match existing style** — even if you'd do it differently, consistency beats personal preference in someone else's codebase.
4. **Orphans only** — remove imports/variables/functions YOUR change made unused; leave pre-existing dead code alone unless asked.
5. **The exception** — never cut input validation at trust boundaries, error handling for a real failure mode, security, or accessibility for the sake of "simplicity". Those aren't scope creep, they're the job.

## Red flags

"While I'm here...", "This would be cleaner if I also...", a diff that touches files nobody asked about, a rewrite where an edit would do.

## Ties into this plugin's hooks

- `gateguard-fact-force` item 5 requires exactly this before the first Edit/Write.
- `diff-size-nudge` is the mechanical backstop — if this skill was followed, that hook should rarely fire.
