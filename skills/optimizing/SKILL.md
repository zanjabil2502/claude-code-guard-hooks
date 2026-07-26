---
name: optimizing
description: Use when asked to make something faster, benchmark it, or choose the best implementation by repeated measurement. Suggested automatically when a prompt mentions performance/latency issues.
license: MIT
---

# Optimizing

Adapted from ecc:benchmark-optimization-loop, condensed for this plugin.

**Core principle:** "make it faster" without a baseline is guessing. Measure first, change one thing, measure again.

## Required before optimizing

- **The operation being optimized** — one specific thing, not "the whole app".
- **The correctness gate that must stay green** — existing tests must still pass after every change; a faster but wrong implementation is a regression, not an optimization.
- **The metric** — wall time, p95 latency, rows/sec, cost/run, memory. Pick one primary metric before starting; "it feels faster" isn't a metric.

## Loop

1. Measure the baseline with the real metric, not a guess.
2. Change exactly one thing.
3. Measure again. Compare to baseline, not to the previous iteration (regressions compound silently otherwise).
4. Keep the change only if the correctness gate is still green AND the metric improved. Otherwise revert and try a different single change.

## Ties into this plugin's hooks

- `stop-test-coverage`/`stop-format-typecheck` are the correctness gate this skill requires before trusting any speed improvement — don't optimize on a red baseline.
- `gateguard-fact-force` item 5's minimum-change requirement applies here too: an optimization pass that also refactors unrelated code makes it impossible to tell which change caused which effect.
