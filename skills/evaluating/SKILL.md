---
name: evaluating
description: Use when comparing two or more approaches, tools, or implementations - state the criteria before scoring the options. Suggested automatically when a prompt asks to compare or "which is better".
license: MIT
---

# Evaluating

Original to this plugin (no strong single-skill match in ecc/superpowers for general technical comparison - ecc:agent-eval is specifically for comparing coding agents, not general trade-offs), following the same evidence-first spirit as `verifying`.

**Core principle:** state the criteria before you see the options score against them. Scoring first and justifying after produces whatever answer you already wanted.

## Sequence

1. **Name the criteria** — what actually matters for this decision (performance, maintainability, dependency footprint, learning curve, cost)? Write them down before comparing.
2. **Weight them if they conflict** — if two criteria pull in different directions, say which one wins and why, up front.
3. **Score each option against each criterion** with evidence, not vibes — a benchmark number, a line count, an existing precedent in the codebase — not "feels cleaner".
4. **State the trade-off explicitly** in the recommendation — no option wins on every axis; say what's being given up.

## Red flags

Comparing options before naming criteria, a recommendation with no stated trade-off (nothing is free), "obviously X is better" without evidence.

## Ties into this plugin's hooks

- Mirrors `verifying`'s "evidence before claims" principle, applied to comparisons instead of completion claims.
- If the evaluation is between "write this myself" vs "use an existing dependency", that's the `exploring` skill's reuse ladder, not this one — use `evaluating` for comparisons the reuse ladder doesn't resolve.
