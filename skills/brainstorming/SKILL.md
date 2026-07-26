---
name: brainstorming
description: Use before any creative/open-ended work - new features, components, or ambiguous requests - to explore intent and design before implementation. Suggested automatically when a prompt is open-ended ("how should I...", "what's the best way...").
license: MIT
---

# Brainstorming

**Hard gate:** do not write code, scaffold a project, or take any implementation action until a design has been presented and approved — even for something that looks simple. Unexamined assumptions on "simple" work cause the most wasted effort.

## Process

1. **Explore project context** — check existing files, docs, recent commits.
2. **Ask one question at a time** — purpose, constraints, success criteria. Prefer multiple-choice.
3. **Propose 2-3 approaches** with trade-offs, lead with a recommendation.
4. **Present the design** in sections scaled to complexity — a few sentences for something small, more for something nuanced. Check in after each section.
5. **Get approval before implementing.**
6. **Save it** — invoke the `writing` skill to save the approved design to `.docs/YYYY-MM-DD-<topic>-design.md`, then hand off to `planning`.

## Ties into this plugin's hooks

- `gateguard-fact-force` item 5 ("if a simpler approach exists, say so instead of proceeding") is this skill's step 3, applied at the point of writing code.
- The output of this skill (an approved design) is exactly what `planning` needs as input — brainstorming's terminal state is handing off to the `planning` skill, not writing code directly.
