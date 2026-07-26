---
name: refactoring
description: Use for behavior-preserving structure changes - extract modules, remove duplication, reduce nesting, rename for clarity - when structure should improve but behavior must not change. Suggested automatically when a prompt asks to refactor/restructure.
license: MIT
---

# Refactoring

Adapted from ecc:orch-refine-code, condensed for this plugin.

**Core principle:** same behavior, better structure. If behavior is meant to change at all, this is the wrong approach - do a normal implementation instead, don't smuggle a behavior change in as a "refactor".

## Sequence

1. Confirm tests are green *before* touching anything — if they're not, that's a pre-existing bug, not part of this refactor's scope.
2. Restructure: extract modules, remove duplication, kill dead code you introduce orphans of, reduce nesting, rename for clarity.
3. Keep tests green throughout — run them after each meaningful step, not just at the end.
4. Review the diff: every changed line should be structural, not behavioral. If a test needed to change to keep passing, that's a signal behavior moved — stop and check whether that was intended.

## What NOT to do

Don't "improve" adjacent code you weren't asked to touch. Don't refactor things that aren't broken just because you're in the file. Don't bundle a behavior change into the same commit as a structural one — they need to be reviewable independently.

## Ties into this plugin's hooks

- `gateguard-fact-force` item 5 ("no unrelated cleanup... every line traces to the instruction") is exactly the boundary this skill enforces for refactors specifically.
- `diff-size-nudge` will warn if a refactor touches more than it should — treat that warning as a scope-check, not noise to dismiss.
