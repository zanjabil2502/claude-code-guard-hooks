---
name: finishing
description: Use when implementation is complete, tests pass, and review is done - decide explicitly how to integrate the work (merge, PR, or cleanup) instead of leaving it dangling. Suggested automatically when a prompt signals the work is ready to land.
license: MIT
---

# Finishing

**Core principle:** completed work that never gets integrated is still unfinished. Decide explicitly, don't just stop.

## Prerequisites (don't start this until true)

- `testing`/`verifying`: tests actually ran and passed, not assumed.
- `reviewing`: a review pass happened and Critical/Important issues were addressed.

## Options (present, don't assume)

1. **Merge directly** — small, low-risk change, already on the target branch or a fast-forward away.
2. **Open a PR** — needs another person's review, or the repo's convention requires it.
3. **Clean up and stop here** — exploratory work, a spike, or work that turned out not to be needed (say so, per `yagni`). Remove the branch/worktree rather than leaving it stale.

State which one applies and why, rather than silently picking one.

## Ties into this plugin's hooks

- Comes after `stop-review-nudge`/`stop-test-coverage` in the natural flow: verify, review, then decide how to land it.
- If `worktrees` isolation was used earlier, this is the matching cleanup step, including `git worktree remove`.
