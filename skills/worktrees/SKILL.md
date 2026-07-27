---
name: worktrees
description: Use before starting feature work that needs isolation from the current workspace, or before executing an implementation plan from the planning skill - ensures the change can be abandoned cleanly without touching the main workspace.
license: MIT
---

# Worktrees

**Core principle:** isolate risky or large work so it can be abandoned cleanly without leaving the main workspace dirty.

## When to use

- A change big enough to span multiple sessions or many files.
- Anything you might need to abandon and restart from a clean state.
- Running an implementation plan from `planning`, where a reviewer needs a clean baseline to diff against.

## How

```bash
git worktree add ../<repo>-<feature> -b <feature-branch>
cd ../<repo>-<feature>
```

Work entirely inside the new directory. The original workspace stays untouched, nothing to `git stash`/`git reset` if the approach doesn't pan out. Remove it when done: `git worktree remove ../<repo>-<feature>`.

## When NOT to use

Small, single-file fixes. A worktree is overhead the `yagni` skill would flag if applied to process itself, not just code.

## Ties into this plugin's hooks

- Natural follow-up to `planning`: once a plan exists, isolating its execution avoids the main workspace absorbing a half-finished change if the plan gets scrapped.
- `finishing` is the matching cleanup step once the isolated work is done.
