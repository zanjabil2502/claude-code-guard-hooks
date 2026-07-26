---
name: yagni
description: Use before writing any new file, function, or abstraction - the strict test for whether it should exist at all. Companion to gateguard-fact-force item 2 and the exploring skill's reuse ladder.
license: MIT
---

# YAGNI

**Core principle:** the fastest code to write, review, and maintain is code that doesn't exist. Speculative code is a liability the moment it's written, not just the moment it turns out unused.

## The Iron Law

```
NO NEW CODE WITHOUT A NAMED, PRESENT-TENSE REQUIREMENT
```

"Might need it later," "in case requirements change," "for flexibility" are not present-tense requirements - they're guesses about the future, and guesses about the future are usually wrong.

## The test

Before writing anything new, answer in one line: which part of the CURRENT instruction requires this to exist? If you can't point to a specific piece of what was actually asked, don't write it.

## Red flags

- "While I'm here, I'll also add..."
- "This might be useful later"
- "Let's make this configurable" (for a value that has exactly one caller)
- An interface with exactly one implementation
- A parameter nobody passes yet
- Error handling for a case that can't occur given the caller's guarantees

## Rationalizations

| Excuse | Reality |
|---|---|
| "It's basically free to add" | Every line is a line someone reads, tests, and maintains forever |
| "We'll probably need it" | Probably ≠ definitely. Add it when definitely arrives |
| "It's more flexible this way" | Flexibility nobody uses is complexity everybody pays for |
| "I already wrote it" | Sunk cost. Delete it if the test above fails |

## Ties into this plugin's hooks

- `gateguard-fact-force` item 2 (write) asks this exact question before allowing the first Write of a new file.
- Once this test passes, hand off to `exploring`'s reuse ladder to confirm the requirement isn't already met by existing code/stdlib/native features/a dependency already installed.
