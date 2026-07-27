---
name: debugging
description: Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes. Suggested automatically by this plugin's user-prompt-skill-router when a prompt looks like a bug report.
license: MIT
---

# Debugging

**Core principle:** find root cause before attempting fixes. Symptom fixes are failure.

## The Iron Law

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

## Four Phases (complete each before the next)

1. **Root cause investigation** — read the full error/stack trace, reproduce it reliably, check what changed recently (`git diff`/`git log`), and for multi-component systems, add logging at each boundary to find WHERE it breaks before guessing WHY.
2. **Pattern analysis** — find a working example of the same pattern elsewhere in the codebase; list every difference between working and broken, however small.
3. **Hypothesis and test** — state one hypothesis ("I think X because Y"), make the smallest possible change to test it, verify before continuing. One variable at a time.
4. **Implementation** — write a failing test that reproduces the bug first (this plugin's `gateguard-fact-force` item 6 already requires naming this check), then the minimal fix, then verify. If 3+ fixes have failed, stop — that's an architecture problem, not a hypothesis problem.

## Red flags — stop and return to phase 1

"Quick fix for now", "just try changing X", "I'll manually verify", "it's probably X", "one more fix attempt" (after 2+ tries already failed).

## Ties into this plugin's hooks

- `gateguard-fact-force` item 1 ("root cause, not symptom") is phase 1-2 of this skill, enforced at the gate.
- `stop-test-coverage` checks whether a test was touched at all — this skill is *how* to write the right one (phase 4).
- 3+ failed fixes pointing at an architecture problem, not a hypothesis problem, is a `hitl-checkpoint` fork if the fix requires a decision only the user can make (e.g. which subsystem's contract is wrong).
