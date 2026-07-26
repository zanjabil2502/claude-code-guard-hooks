---
name: verifying
description: Use before claiming work is complete, fixed, or passing, before committing or creating PRs - requires running the actual verification command and reading its output first. Not currently wired to a prompt-router category; invoke directly before any completion claim.
license: MIT
---

# Verifying

Adapted from superpowers:verification-before-completion, condensed for this plugin.

**Core principle:** evidence before claims, always. Claiming work is complete without running the check is not efficiency, it's a guess presented as a fact.

## The Iron Law

```
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE
```

## The gate

Before any "done", "fixed", "passing", or similar claim:

1. Identify the exact command that proves it (test run, build, lint, the specific reproduction of the original bug).
2. Run the full command now — not a memory of an earlier run.
3. Read the full output: exit code, failure count, actual text.
4. Only then state the claim, with the evidence attached.

"Should work now", "I'm confident", "the linter passed" (linter ≠ compiler ≠ tests) are not verification.

## Ties into this plugin's hooks

- `stop-test-coverage` and `stop-format-typecheck` run automatically at Stop — but a hook seeing zero output doesn't mean zero problems, it means the hook ran. This skill is the manual check for what hooks can't infer: does the fix actually address the original symptom.
- `gateguard-fact-force` item 6 asks you to *name* a runnable check before editing; this skill is the matching requirement to *run* it before claiming the work is done.
