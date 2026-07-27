---
name: planning
description: Use when you have a spec or requirements for a multi-step task, before touching code. Suggested automatically when a prompt looks like a new build/feature request.
license: MIT
---

# Planning

**Core principle:** write the plan assuming the implementer has zero context on this codebase. Document which files to touch, in what order, and how to verify each step.

## Isolation first, for large or risky plans

Before defining tasks: if this plan is big enough to span multiple sessions, or risky enough that you might need to abandon it, invoke `worktrees` to isolate the work before making the first edit.

## File structure first

Before defining tasks, map which files will be created or modified and what each is responsible for. Prefer smaller, focused files over large ones that do too much — this also keeps `diff-size-nudge` quiet, since small well-scoped files rarely trigger its size warning.

## Task sizing

A task is the smallest unit that carries its own test cycle. Each task:
- Names exact files to create/modify (paths, not descriptions).
- States what it consumes from earlier tasks and produces for later ones (exact function names/signatures).
- Ends with an independently testable, working deliverable.
- Is 2-5 steps: write the failing test → run it, confirm it fails → implement minimally → run it, confirm it passes → commit.

## Global constraints

Copy the spec's project-wide requirements (version floors, naming rules, platform requirements) into the plan header once — every task inherits them implicitly, so they don't need repeating per task.

## Save the plan

Once the task list is final, invoke the `writing` skill to save it before implementation starts — a plan that only exists in conversation is gone the moment context compacts.

- Default: `.docs/YYYY-MM-DD-<topic>-plan.md` — a single, self-contained plan document.
- If this feature is comprehensive enough that the plan needs a companion document (a separate design doc, or recorded research/exploration the plan depends on) — more than one document for the same feature — use `.docs/<feature>/` instead: `1-<feature>-plan.md`, `2-<feature>-design.md`, and so on, numbered in read order. Don't default to this for a plan that's genuinely one document; see `writing` for the full convention.

## Ties into this plugin's hooks

- `gateguard-fact-force` item 2 (write) asks for a YAGNI check before any new file — a plan built this way already answers it per-file.
- `stop-test-coverage` expects a test to accompany source changes — task sizing above bakes that in per task, not as an afterthought.
- A plan that hits a fork only the user can resolve (architecture preference, scope call, priority tradeoff) — see `hitl-checkpoint` before guessing which branch to plan for.
