---
name: recap
description: Use at the end of a response that changed files or completed multi-step work - summarize what was actually done, in plain language, as a bullet list. Suggested automatically by stop-recap-nudge when at least one file changed this response.
license: MIT
---

# Recap

**Core principle:** the reader wants to know what changed, not how clever the process was.

## Format

- Bullet points, one line each.
- Plain words, no jargon the reader has to look up.
- Past tense — what WAS done, not a plan or what's next (unless something genuinely needs a decision).
- Skip steps that didn't matter to the outcome (exploration, dead ends, retries).

## What to include

- Files created/changed, one short phrase each ("added X to Y", "fixed Z").
- Anything the user needs to know or decide (an open question, a risk, a follow-up).

## What NOT to do

No headers, no essay, no restating the user's request back to them. If the work was small, the recap is two lines — don't pad it to look thorough. No box borders either — a plain line separator is enough to set the recap apart from the rest of the response.

## Example format

```
Recap
─────────────────────────
- Added the recap skill
- Wired post-edit-recap-marker + stop-recap-nudge
- Fixed stop-test-coverage never being wired
```

## Ties into this plugin's hooks

- `post-edit-recap-marker` + `stop-recap-nudge` suggest this skill automatically at Stop, whenever at least one Edit/Write/MultiEdit happened this response.
