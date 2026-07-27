---
name: writing
description: Use after brainstorming, exploring, planning, or evaluating produces a design, plan, or finding worth keeping - write it to .docs/ in the project instead of leaving it only in conversation. Not about documentation content (see documenting) - this is about capturing planning-stage output as a durable file.
license: MIT
---

# Writing (planning output)

**Core principle:** a design, plan, or exploration finding that only exists in the conversation is lost the moment context compacts or the session ends. Write it down.

## Convention

Two shapes, picked by how many documents this feature actually needs — don't
default to the folder shape for a single file, and don't cram an
already-multi-document feature flat.

**Single document (the default)** — `brainstorming`, `exploring`,
`evaluating`, and most `planning` output:
- Location: `.docs/` at the project root (create it if it doesn't exist).
- Filename: `YYYY-MM-DD-<topic>-<kind>.md`, kind is one of `design`, `plan`,
  `exploration`, `recap`, `evaluation`.
- One file per artifact — don't append unrelated work to an existing file.

**Multi-document feature** — only when `planning` output for one feature is
comprehensive enough to genuinely need more than one document (e.g. a plan
plus a separate design doc, or a plan plus recorded research/exploration
that fed it):
- Location: `.docs/<feature>/` — one folder per feature.
- Filename: `N-<feature>-<kind>.md`, `N` starting at `1` and incrementing in
  the order a reader should go through them (`1-<feature>-plan.md`,
  `2-<feature>-design.md`, and so on) — the number carries the read order,
  so don't skip or reuse one.
- Still one file per artifact inside the folder, same rule as the flat case.

## When to write

- After `brainstorming` produces an approved design → `.docs/YYYY-MM-DD-<topic>-design.md`.
- After `planning` produces a task breakdown → `.docs/YYYY-MM-DD-<topic>-plan.md`, or `.docs/<feature>/N-<feature>-plan.md` if this feature already has (or will have) more than one document — see `planning`'s own note on this.
- After `exploring` produces findings about an unfamiliar codebase → `.docs/YYYY-MM-DD-<topic>-exploration.md`.
- After `evaluating` produces a comparison → `.docs/YYYY-MM-DD-<topic>-evaluation.md`.
- Only for genuinely multi-step or decision-bearing output — a one-line answer doesn't need a file. Applying `yagni` to documentation itself: don't write a file nobody will read (this applies doubly to the folder shape — don't create `.docs/<feature>/` for what's actually one document).

## Ties into this plugin's hooks

- `doc-file-warning` flags non-standard doc file names on Write — the `.docs/YYYY-MM-DD-<topic>-<kind>.md` convention above is deliberately consistent so it doesn't trip that warning.
- Pairs with `brainstorming`, `planning`, `exploring`, `evaluating` as their natural last step, not a replacement for any of them.
