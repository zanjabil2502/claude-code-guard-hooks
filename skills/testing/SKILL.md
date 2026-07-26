---
name: testing
description: Use when implementing any feature or bugfix, before writing implementation code - write the test first. Suggested automatically when a prompt asks to write/add tests.
license: MIT
---

# Testing

Adapted from superpowers:test-driven-development, condensed for this plugin.

**Core principle:** if you didn't watch the test fail, you don't know if it tests the right thing.

## The Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

## Red-Green-Refactor

1. **RED** — write one minimal test for one behavior, clear name, real code (mock only if unavoidable).
2. **Verify RED** — run it. Confirm it fails, and fails for the right reason (feature missing, not a typo). A test that passes immediately is testing nothing.
3. **GREEN** — write the simplest code that passes. No extra options, no "while I'm here" features — that's what `gateguard-fact-force` item 5 already blocks at the edit gate.
4. **Verify GREEN** — run it. Confirm it passes and nothing else broke.
5. **REFACTOR** — clean up only after green. Keep tests green, don't add behavior.

## Red flags

Code before test, test written after and passes immediately, "I already manually tested it," "tests after achieve the same goal" (they don't — tests-after verify what you remember, tests-first force discovering edge cases you didn't).

## Ties into this plugin's hooks

- `stop-test-coverage` warns when source changed and no test file was touched — this skill is why that check exists and what satisfies it.
- `gateguard-fact-force` item 6 ("name the runnable check you'll leave behind") is this skill's step 1, made mandatory at the gate for non-trivial logic.
