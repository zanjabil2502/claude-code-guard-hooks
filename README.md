# claude-code-guard-hooks

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Hooks for [Claude Code](https://claude.com/claude-code) that don't just *suggest* — they check.

The gate refuses your first edit until a skill has actually been invoked, and it knows the difference because it reads the session transcript for the `tool_use` record. Everything else here follows from that one idea: **a rule nothing verifies is a rule the model can drift away from under context pressure.**

Built from a curated subset of [ECC](https://github.com/affaan-m/ECC)'s hooks, with [Ponytail](https://github.com/DietrichGebert/ponytail)'s YAGNI/simplicity discipline and [superpowers](https://github.com/obra/superpowers)' skill library folded directly into the gate — without the 277-skill / 67-agent library that real usage showed almost nobody invokes.

## Table of contents

- [What makes this different](#what-makes-this-different)
- [How it works](#how-it-works)
- [The closed loop: hooks that get skills invoked](#the-closed-loop-hooks-that-get-skills-invoked)
- [One channel to the model](#one-channel-to-the-model-additionalcontext-never-stderr)
- [Features](#features)
- [What's included](#whats-included)
- [Skills](#skills)
- [Karpathy + Ponytail rules, baked into the gate](#karpathy--ponytail-rules-baked-into-the-gate)
- [Routing: how a skill finds you](#routing-how-a-skill-finds-you)
- [Full lifecycle: pre-code, code, post-code](#full-lifecycle-pre-code-code-post-code)
- [What was deliberately left out](#what-was-deliberately-left-out)
- [Install](#install)
- [Configuration](#configuration)
- [Requirements](#requirements)
- [Benchmarking](#benchmarking)
- [License](#license)

## What makes this different

Every comparison below was measured against **ECC 2.0.0 as installed locally** (`~/.claude/plugins/cache/ecc/ecc/2.0.0`), not from memory or documentation.

| | claude-code-guard-hooks | ECC 2.0.0 |
|---|---|---|
| Skills | 21 | 277 |
| Agents | 0 | 67 |
| Facts demanded by the edit gate | **7** (8 on security-sensitive paths) | 4 |
| Gate requires a Skill to be invoked | **yes** | no |
| Reads transcript *contents* | **yes** — scans for `Skill` and `AskUserQuestion` `tool_use` records | no — hashes `transcript_path` as a session-key fingerprint only |
| Review enforced at `Stop` | **yes** (blocking on `strict`) | no |
| Hooks that reach the model | **25 of 44** emit `additionalContext` | 9 of 46 |
| Config namespace | `CCGH_*` | `ECC_*` |

The row that matters most is the third-from-last pair. ECC's `gateguard-fact-force` reads `transcript_path` exactly once, at line 721, and only to derive a hashed filename for its state file — it never opens the transcript. `grep -c 'Skill'` against its gate returns **0**. So ECC's gate asks for facts and accepts *any* retry as compliance: the model can answer with prose that sounds right, and nothing is the wiser.

This plugin's gate opens the transcript and looks for the actual `tool_use` record. A retry without the invocation gets denied again.

### Versus the other plugins in this space

- **ECC** is a library-first plugin: 277 skills, 67 agents. Analysis of 257 real session transcripts showed the skill/agent library was invoked explicitly in the *single digits total*, while a small set of hooks fired thousands of times doing load-bearing work. This plugin keeps the working set and drops the library.
- **Ponytail** is a persona: YAGNI, reuse-before-build, shortest-working-diff. Good rules, but a persona is prose — nothing blocks a tool call when it's ignored. Here those rules are numbered, checkable items inside a blocking gate.
- **superpowers** is a skill library with excellent individual skills (systematic-debugging, TDD, verification-before-completion). This plugin adapts the best of them into its own bundled skills and then *routes* them, so they surface at the right moment instead of waiting to be browsed.
- **karpathy-skills** ships `karpathy-guidelines`, invoked explicitly **3 times across 257 sessions**. Its checkable subset now lives in gate items 5 and 6.

The through-line: those plugins all depend on the model *choosing* to reach for them. This one removes the choice at the points where it matters, and verifies the rest.

## How it works

The lifecycle, end to end. Solid arrows are enforced paths; the gate loops until its condition is met.

```mermaid
flowchart TD
    P["UserPromptSubmit<br/><b>user-prompt-skill-router</b>"] -->|task-shape signal| PS["suggests brainstorming · planning<br/>exploring · debugging · security-review"]
    PS --> E1["Claude attempts Edit / Write"]

    E1 --> G["PreToolUse<br/><b>gateguard-fact-force</b>"]
    G --> Q{"first edit of<br/>this file?"}
    Q -->|no| ALLOW["allowed"]
    Q -->|yes| DENY["<b>deny</b> + 8 facts<br/>+ required Skill name"]
    DENY --> INV["Claude invokes the Skill<br/>and answers the facts"]
    INV --> RETRY["retry the same Edit"]
    RETRY --> CHK{"transcript contains<br/>the Skill tool_use?"}
    CHK -->|no| DENY
    CHK -->|yes| ALLOW

    ALLOW --> POST["PostToolUse<br/>lint · typecheck · a11y<br/>auth-session-check · diff-size-nudge"]
    POST --> STOP["Stop<br/><b>stop-review-nudge</b>"]

    STOP --> TRI{"security-sensitive<br/>or ≥3 files?"}
    TRI -->|yes| ADV["adversarial-review<br/>+ closing security fact<br/>+ HITL transcript fact"]
    TRI -->|no| REV["reviewing"]
    ADV --> PROF{"strict profile?"}
    REV --> PROF
    PROF -->|no| END["response ends"]
    PROF -->|yes| VCHK{"review in transcript<br/>AND gap resolved?"}
    VCHK -->|yes| END
    VCHK -->|"no (max 3×)"| STOP
```

## The closed loop: hooks that get skills invoked

This is the mechanism the whole plugin is built around, so it's worth being precise about what a hook can and cannot do.

**A hook cannot call a skill.** Only the model can. What a hook *can* do is two things — and doing both closes the loop:

1. **Ask, on a channel the model actually reads** (`additionalContext`, or `permissionDecisionReason` when denying).
2. **Refuse to move on until the transcript proves the invocation happened.**

Neither half works alone. Asking without verifying is a suggestion. Verifying without asking is worse than useless — it waits forever on something nothing ever requested. (That second failure mode was real in this repo; see [One channel to the model](#one-channel-to-the-model-additionalcontext-never-stderr).)

```mermaid
sequenceDiagram
    participant C as Claude
    participant H as gateguard-fact-force
    participant T as session transcript

    C->>H: Edit(src/auth/login.py)
    Note over H: first edit this session<br/>+ security-sensitive path
    H-->>C: DENY — "invoke security-review,<br/>then present these 8 facts"
    Note over C,T: the ask arrived on permissionDecisionReason,<br/>so Claude can act on it
    C->>T: Skill(claude-code-guard-hooks:security-review)
    C->>H: Edit(src/auth/login.py) — retry
    H->>T: scan tail for Skill tool_use
    T-->>H: found
    H-->>C: ALLOW
```

Three separate requirements ride this same mechanism:

| Requirement | Verified by | Fires |
|---|---|---|
| `gate-fact-verification` invoked | `Skill` `tool_use` in transcript | first Edit/Write of the session |
| `security-review` invoked | `Skill` `tool_use` in transcript | first security-sensitive file of the session |
| `reviewing` / `adversarial-review` invoked | `Skill` `tool_use` count, compared against a stored "already spent" count | at `Stop`, on `CCGH_HOOK_PROFILE=strict` |

That last one uses a *count*, not a boolean, on purpose: one review invoked early shouldn't silently cover edits made after it. Each fresh batch of changes needs its own fresh invocation.

Two deliberate economies keep this from being annoying:

- **One deny, not two.** The skill requirement and the file's facts are combined into a single deny message, so "invoke the skill" and "present the facts" happen in the same model turn.
- **Once per session, not per file.** After the first verified invocation, every later file goes through the ordinary one-deny-then-allow per-file gate.

### The same trick, applied to asking *you*

Gate item 7 used to read *"confirm you asked via AskUserQuestion"* — a self-report, the exact pattern the rest of the gate exists to distrust. But `AskUserQuestion` is a `tool_use` too, so it leaves the same kind of record a `Skill` call does. The gate now counts the real ones and states the count back:

> *Transcript fact: AskUserQuestion has not been used this session, so "I already asked" isn't available as an answer — either ask now or state that no such fork exists.*

`stop-review-nudge` repeats the fact on escalated responses, right before the response would have ended.

**The honest limit:** the gate can prove an ask *happened*. It cannot prove one was *warranted*, or that a missing one should have been there — deciding a fork is genuinely user-only, rather than something a `grep` would have settled, stays a judgment call. See [`hitl-checkpoint`](skills/hitl-checkpoint/SKILL.md) for the classification discipline itself.

## One channel to the model: `additionalContext`, never stderr

A hook has exactly one way to say something the model will read, and it isn't the obvious one:

| What the hook writes | Who sees it |
|---|---|
| stderr, exit 0 | **nobody** — discarded |
| plain stdout, exit 0 | only on `UserPromptSubmit` / `SessionStart` |
| `hookSpecificOutput.additionalContext` | the model, on every event that supports it |
| stderr, exit 2 | the model, framed as an error |

This fails silently, which is why it's easy to get wrong — and this plugin got it wrong. Most gap-fill hooks (`a11y-check`, `diff-size-nudge`, `stop-test-coverage`, `auth-session-check`, every lint hook) wrote their findings to stderr. They ran, found real issues, and told no one. The worst case was structural rather than merely quiet: a hook that *demands a skill be invoked* while writing that demand to stderr, then checks the transcript for the invocation, is waiting on something nothing ever asked for.

The rules now:

- **A hook that wants the model to do something emits `additionalContext`.** Non-negotiable when the hook later verifies the thing happened.
- **`Stop` does not need `decision: "block"` to be heard.** Per Claude Code's own schema, `additionalContext` on `Stop` is *"non-error feedback delivered to the model; the conversation continues so the model can act on it."* Blocking is reserved for a genuine must-not-end condition — using it for advice frames a suggestion as an error and reads as though the assistant halted.
- **stderr is for the operator**, not the model: the hook crashed, a batch was skipped, a diagnostic. Findings about *your code* never go there.
- **HITL follows the same rule**: hook → model as `additionalContext`, model → user as `AskUserQuestion` rather than a sentence buried in prose. A checkpoint raised on a channel nobody reads is the same as no checkpoint.

`bash benchmarks/run-benchmark.sh visibility` enforces this. The other phases capture `2>&1` and therefore pass regardless of channel — which is exactly how this suite once reported 20/20 while most hooks were talking to nobody. The visibility phase captures stdout only and validates the envelope, including that `hookEventName` matches the event the hook ran under.

## Features

- **Investigation-first gate.** `gateguard-fact-force` blocks the first Edit/Write per file until real facts are presented — importers, existing duplicates, data schema, minimum/surgical scope — not a checklist the model can silently skip.
- **Enforced skill invocation, not a self-report.** The gate scans the session transcript for evidence a required skill was actually invoked before letting a retry through.
- **Three-layer security enforcement for auth code.** A login endpoint that verifies credentials but never issues a session/token gets caught three times: before the write (gate item 8), immediately after (`auth-session-check` reads the file back from disk), and again at `Stop` if still unresolved. Benchmarking showed skill text alone did *not* close this gap — three rounds of enriching the checklist produced identical code; only the hook-level enforcement changed the output.
- **Adversarial multi-lens review.** `adversarial-review` dispatches independent correctness/security/over-engineering reviewers concurrently and reports only findings that survive a dedicated attempt to refute them. Auto-escalated from single-reviewer `reviewing` for security-sensitive or multi-file changes.
- **HITL discipline, transcript-checked.** `hitl-checkpoint` governs when to stop and ask versus proceed on a flagged assumption — and the gate reports whether you actually asked.
- **21 self-contained Skills, auto-routed.** Three independent routing mechanisms (prompt-shape, file-path, post-edit) surface the right skill at the right moment.
- **Language-aware quality gates.** Python (`ruff`/`mypy`), Go (`go vet` + `golangci-lint`), Rust (`clippy`), JS/TS (ESLint), Shell (`shellcheck`), plus accessibility heuristics and dependency vulnerability scanning. All best-effort: silent no-op when the tool isn't installed.
- **Benchmarked, not asserted.** 27 synthetic scenarios across pre-code/code/post-code/visibility phases, plus a documented live A/B methodology.
- **Plays well with others.** All config namespaced under `CCGH_*`, independent of ECC's `ECC_*` — install both side by side.

## What's included

35 hook registrations across 8 events. Core set:

| Hook | Event | What it does |
|---|---|---|
| `gateguard-fact-force` | PreToolUse (Edit/Write/MultiEdit, Bash) | Blocks the first Edit/Write per file and demands investigation before allowing it |
| `suggest-compact` | PreToolUse (Edit/Write) | Suggests `/compact` at accurate context-usage thresholds |
| `config-protection` | PreToolUse (Write/Edit/MultiEdit) | Blocks modifications to linter/formatter configs; steers toward fixing code instead of weakening configs |
| `pre-bash-dispatcher` | PreToolUse (Bash) | Consolidated Bash preflight: tmux reminders, git push reminders, commit quality, gateguard |
| `mcp-health-check` | PreToolUse/PostToolUse/PostToolUseFailure | Checks MCP server health, blocks unhealthy servers, tracks failures, attempts reconnect |
| `quality-gate` | PostToolUse (Edit/Write/MultiEdit) | Formats non-JS/TS files: Biome/Prettier for json/md, `gofmt`, `ruff format` |
| `design-quality-check` | PostToolUse (Edit/Write/MultiEdit) | Warns when frontend edits drift toward generic, template-looking UI |
| `post-edit-accumulator` | PostToolUse (Edit/Write/MultiEdit) | Records edited JS/TS files for one batched format+typecheck at Stop |
| `post-edit-console-warn` | PostToolUse (Edit) | Warns about `console.log` left in edited files |
| `stop-format-typecheck` | Stop | Batch-formats and typechecks (`tsc`) all JS/TS touched this response |
| `check-console-log` | Stop | Final `console.log` sweep across modified files |
| `doc-file-warning` | PreToolUse (Write) | Warns about non-standard documentation files |
| `session-start-bootstrap` | SessionStart | Loads prior context, detects the project's package manager |
| `pre-compact` | PreCompact | Saves an LLM-generated state summary before context is compacted |
| `session-end-marker` | SessionEnd | Non-blocking session-end lifecycle marker |
| `pre-edit-skill-router` | PreToolUse (Edit/Write/MultiEdit) | Suggests a skill based on file extension or security-sensitive path, once per category per session |
| `user-prompt-skill-router` | UserPromptSubmit | Suggests a skill from prompt shape before any file is touched |

### Gap-fill (not in ECC at all)

| Hook | Event | What it does |
|---|---|---|
| `python-typecheck` | PostToolUse | `ruff check` (and `mypy` if configured): ECC's `quality-gate` only *formats* Python |
| `go-vet` | PostToolUse | `go vet` scoped to the edited file's package: ECC only runs `gofmt` |
| `golangci-lint` | PostToolUse | The stricter linter tier above `go vet` |
| `shellcheck-bash` | PostToolUse | `shellcheck` on `.sh`/`.bash`: ECC has no shell linting at all |
| `eslint-check` | PostToolUse | ESLint on JS/TS: ECC only formats and typechecks, never lints |
| `rust-clippy` | PostToolUse | `cargo clippy` on the edited crate: ECC has no Rust coverage |
| `diff-size-nudge` | PostToolUse | Warns when one edit looks larger than surgical (Ponytail: "shortest working diff wins") |
| `post-edit-source-tracker` + `stop-test-coverage` | PostToolUse + Stop | Warns once at Stop if source changed but no test-looking file was touched |
| `dependency-audit` | PostToolUse | `npm audit`/`pip-audit`/`cargo audit`/`govulncheck` when a manifest is edited |
| `a11y-check` | PostToolUse | Regex heuristics on `.jsx`/`.tsx`/`.html`: missing `alt`, unlabeled inputs, icon-only buttons, clickable `<div>` without `role` |
| `auth-session-check` | PostToolUse | On security-sensitive paths: reads the file back and flags a login route with no visible session/token issuance |
| `post-edit-review-marker` + `stop-review-nudge` | PostToolUse + Stop | Triages the response into `reviewing` or `adversarial-review`; enforces it on `strict` |

All lint/typecheck gap-fill hooks silently no-op when the underlying binary isn't installed. `diff-size-nudge` and `stop-test-coverage` are pure JS heuristics — always active.

## Skills

All 21, roughly in lifecycle order.

| Skill | Use it for |
|---|---|
| `brainstorming` | Explore intent and design before implementation |
| `planning` | Break a spec into a task-by-task plan |
| `worktrees` | Isolate risky work so it can be abandoned cleanly |
| `exploring` | Search for existing code/stdlib/dependencies before writing new |
| `yagni` | The strict test for whether something should exist at all |
| `hitl-checkpoint` | When to stop and ask vs. proceed on a flagged assumption |
| `gate-fact-verification` | Verify each gate fact with an actual tool call, not memory |
| `simplicity` | The strict test for scope, abstraction, and diff size |
| `security-review` | OWASP-style checklist for auth, payment, secrets, endpoints |
| `testing` | Write the test before the implementation |
| `debugging` | Root-cause investigation before proposing a fix |
| `verifying` | Actually run the check and read its output before claiming done |
| `reviewing` | Dispatch a single fresh-eyes reviewer |
| `adversarial-review` | Multi-lens, mutually-skeptical review for high-stakes changes |
| `refactoring` | Behavior-preserving structural changes |
| `optimizing` | Make something faster, backed by repeated measurement |
| `evaluating` | Compare approaches against stated criteria |
| `recap` | Plain-language summary of what changed |
| `finishing` | Decide how to integrate finished work (merge/PR/cleanup) |
| `documenting` | Write or update documentation for existing code |
| `writing` | Save brainstorming/planning output to `.docs/` |

These are the plugin's *own* skills, not references to ECC/superpowers/Ponytail that may or may not be installed. Each was adapted from the best real match found in a full scan of ECC (277 skills), superpowers (13), and Ponytail (6), condensed, and rewritten to reference this plugin's own hooks — `testing` tells you it satisfies `stop-test-coverage`; `reviewing` tells you which hooks already caught formatting and lint so you don't re-litigate them.

**Provenance**: `debugging` ← superpowers:systematic-debugging · `exploring` ← ecc:search-first + ecc:codebase-onboarding · `planning` ← superpowers:writing-plans · `brainstorming` ← superpowers:brainstorming · `reviewing` ← superpowers:requesting-code-review · `testing` ← superpowers:test-driven-development · `verifying` ← superpowers:verification-before-completion · `refactoring` ← ecc:orch-refine-code · `optimizing` ← ecc:benchmark-optimization-loop · `security-review` ← ecc:security-review (504 lines condensed to a checklist) · `adversarial-review` ← ecc:santa-loop (dual-review convergence, condensed into a skill instead of a standalone orchestration agent) · `worktrees` ← superpowers:using-git-worktrees · `finishing` ← superpowers:finishing-a-development-branch · `hitl-checkpoint`, `evaluating`, and `documenting` are original to this plugin.

## Karpathy + Ponytail rules, baked into the gate

Opt-in skills and always-on personas are easy to forget under context pressure, because nothing blocks the tool call when they're ignored. `gateguard-fact-force` already blocks the first Edit/Write per file, so the checkable subset of both was folded into that gate:

| Item | Rule | Source |
|---|---|---|
| 1 (edit) | A bug fix targets the shared root cause (all callers), not one call site | — |
| 2 (write) | YAGNI **first** ("needed, or speculative?" — stop if speculative), *then* the reuse ladder | Ponytail |
| 5 | Minimum change, no speculative abstractions, no unrelated cleanup, every line traces to the instruction — with an explicit exception for input validation, error handling, security, accessibility | Karpathy + Ponytail |
| 6 | Any branch/loop/parser/money/security change names one runnable check left behind | Ponytail |
| 7 | A fork only the user can resolve gets named and asked via `AskUserQuestion` — with the transcript fact attached | this plugin |
| 8 | Security-sensitive paths: confirm session/token issuance and rate-limiting up front | this plugin |

This is enforced, not suggested — the agent cannot proceed with the edit without addressing it. The remaining guidance that isn't mechanically checkable at a single-file gate (state assumptions up front, push back when a simpler approach exists) is left to your CLAUDE.md.

## Routing: how a skill finds you

Three mechanisms, each covering a different moment:

- **`user-prompt-skill-router`** (`UserPromptSubmit`) — inspects raw prompt text for task-shape signals *before any file is touched*, once per category per session:

  | Signal | Suggests |
  |---|---|
  | bug report ("...throwing an error") | `debugging` |
  | auth/payment/credentials ("implement login") | `security-review` — checked before exploring, since it matters most before the first line |
  | exploration ("how does X work") | `exploring` |
  | documentation ("write docs for...") | `documenting` |
  | performance ("this is too slow") | `optimizing` |
  | review request ("review this PR") | `reviewing` |
  | testing task ("write tests for...") | `testing` |
  | comparison ("which is better") | `evaluating` |
  | new build ("let's build...") | `planning` |
  | refactor request | `refactoring` |
  | ready to land ("let's merge") | `finishing` |
  | open-ended ("how should I...") | `brainstorming` |

- **`pre-edit-skill-router`** (`PreToolUse`) — looks up the edited file's extension in [`skill-map.json`](scripts/config/skill-map.json), plus security-sensitive path segments (`auth`, `payment`, `credential`, `token`).
- **`post-edit-review-marker` + `stop-review-nudge`** (`PostToolUse` + `Stop`) — the other end of the gate. Rule-based triage, not a flat suggestion: escalates to `adversarial-review` on a security-sensitive path or `CCGH_ADVERSARIAL_REVIEW_FILE_THRESHOLD`-or-more files.

Not every skill goes through a router. `gate-fact-verification` is required by the gate itself; `yagni` and `simplicity` are named directly in gate items 2 and 5; `writing` is invoked from inside `brainstorming`/`planning`/`exploring`/`evaluating` as their closing step; `verifying` is suggested by `stop-test-coverage`.

## Full lifecycle: pre-code, code, post-code

- **Pre-code** — `brainstorming` → `planning` (optionally isolating in `worktrees`) → `exploring` (reuse ladder) → `yagni` (should this exist at all).
- **Code** — `simplicity` enforced by the gate, backed by per-language lint/format hooks and `diff-size-nudge`.
- **Post-code** — `testing`/`verifying` → `reviewing` or `adversarial-review` → `recap` → `finishing`.

## What was deliberately left out

- `cost-tracker`, `ecc-context-monitor` — confirmed false-positive/inaccurate in practice
- `governance-capture` — gated behind `ECC_GOVERNANCE_CAPTURE=1` upstream and effectively never enabled; fired thousands of times as a pure no-op
- `desktop-notify` — better handled by your own notification script
- `observe-runner`, `evaluate-session`, `ecc-metrics-bridge`, `session-activity-tracker` — internal telemetry for ECC's own learning loop, with no output back to you

## Install

```bash
claude plugin marketplace add zanjabil2502/claude-code-guard-hooks
claude plugin install claude-code-guard-hooks@claude-code-guard-hooks
```

Or manually, in `~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "claude-code-guard-hooks": {
      "source": { "source": "github", "repo": "zanjabil2502/claude-code-guard-hooks" }
    }
  },
  "enabledPlugins": {
    "claude-code-guard-hooks@claude-code-guard-hooks": true
  }
}
```

## Configuration

```bash
CCGH_HOOK_PROFILE=standard         # minimal | standard | strict (default: standard)
CCGH_DISABLED_HOOKS=post:go-vet,post:shellcheck   # comma-separated hook ids to turn off
CCGH_GATEGUARD=off                 # disable just the fact-forcing gate
CCGH_DRY_RUN=1                     # preview which hooks would fire, without running them
CCGH_DIFF_SIZE_EDIT_THRESHOLD=80   # lines before diff-size-nudge warns on an Edit
CCGH_DIFF_SIZE_WRITE_THRESHOLD=200 # lines before diff-size-nudge warns on a Write
CCGH_SKILL_MAP_PATH=/path/to/skill-map.json   # override the extension→skill map
CCGH_ADVERSARIAL_REVIEW_FILE_THRESHOLD=3      # files before escalating reviewing → adversarial-review
CCGH_REVIEW_MAX_BLOCKS=3           # strict only: how many times stop-review-nudge can block before force-allowing
```

**What the profile changes**: on `minimal`/`standard`, `stop-review-nudge` is a non-blocking suggestion the model may decline. On `strict`, the response cannot end until the required review shows up in the transcript *and* no security-sensitive file still has an unresolved auth-session gap. `CCGH_REVIEW_MAX_BLOCKS` force-allows past that after 3 attempts, so a transcript-read edge case can't loop forever. (Claude Code also sets `stop_hook_active` on the `Stop` payload with its own cap via `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`; this plugin's counter is the narrower, per-session one.)

`cargo clippy` runs on the whole crate (no reliable single-file mode) and can be slow on large Rust projects — disable with `CCGH_DISABLED_HOOKS=post:rust-clippy`.

Hook ids match the `id` field in [`hooks/hooks.json`](hooks/hooks.json).

## Requirements

- Claude Code, a recent version supporting the plugin hooks API.
- Node.js — every hook is a Node script; no other runtime is required.
- Optional, per-language: `ruff`/`mypy`, `go` + `golangci-lint`, `cargo` + `clippy`, `eslint`, `shellcheck`, and `npm`/`pip-audit`/`cargo-audit`/`govulncheck`. Every check depending on one of these silently no-ops if it isn't installed — nothing here requires a toolchain you don't already use.

## Benchmarking

```bash
bash benchmarks/run-benchmark.sh              # all 27 scenarios
bash benchmarks/run-benchmark.sh visibility   # just the model-visibility envelope checks
```

Two ways to see what this plugin actually changes, both documented in [`benchmarks/README.md`](benchmarks/README.md):

1. **Synthetic harness** — feeds real payloads directly to each hook and checks the output across four phases (pre-code routing, code-time gates/lint, post-code nudges, model-visibility). Fast, deterministic, no live session needed. This is what verifies every change in this repo before it ships.
2. **Live A/B / true-vanilla baseline** — run identical prompts in two real sessions (with and without this plugin, or a fully stock install via `disable-everything.sh`/`restore-everything.sh`) and compare what the model actually *does*, not just whether a hook fired.

The second one is what surfaced the finding behind this plugin's security enforcement: enriching the `security-review` checklist across three benchmark rounds produced **byte-identical generated code**. Only moving the requirement into hook-level enforcement changed what got written.

## License

Released under the [MIT License](LICENSE). Hook implementations adapted from [ECC](https://github.com/affaan-m/ECC) (also MIT-licensed).
