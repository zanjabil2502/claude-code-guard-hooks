---
name: reviewing
description: Use when completing a task, implementing a feature, or before merging - dispatch a code reviewer for a fresh-eyes check. Suggested automatically when a prompt asks for a review.
license: MIT
---

# Reviewing

**Core principle:** review early, review often. Dispatch a reviewer with precisely the diff and requirements — not your session's history — so it evaluates the work product, not your reasoning trail.

## What this plugin's hooks already caught (don't re-litigate these — check the actual issue instead)

- Formatting/typecheck: `stop-format-typecheck`, `quality-gate`
- Lint: `eslint-check` (JS/TS), `golangci-lint`/`go-vet` (Go), `python-typecheck` (Python), `rust-clippy` (Rust), `shellcheck-bash` (shell)
- Generic UI drift: `design-quality-check`

A review should focus on what those can't catch: does this actually solve the problem, is the design sound, are edge cases handled, is anything missing.

## How to request

1. Get the diff boundary: `BASE_SHA=$(git rev-parse HEAD~1)` (or the relevant base), `HEAD_SHA=$(git rev-parse HEAD)`.
2. Dispatch a reviewer (subagent, or a language-specific ecc reviewer agent if installed) with: what was built, what it should do, and the two SHAs.
3. Act on it: fix Critical issues immediately, fix Important before proceeding, note Minor for later. Push back with reasoning if the reviewer is wrong — don't silently comply with bad feedback.

## Ties into this plugin's hooks

- `gateguard-fact-force` already forces investigation before the first edit; this skill is the equivalent check *after* the work is done.
- Never skip this because "it's simple" — that's the same rationalization `gateguard-fact-force` exists to block at the input side.
- For security-sensitive code, low confidence in the change, or pre-merge on something expensive to get wrong, escalate to `claude-code-guard-hooks:adversarial-review` instead of a single-reviewer pass.
