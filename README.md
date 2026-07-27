# claude-code-guard-hooks

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A curated, high-signal subset of [ECC](https://github.com/affaan-m/ECC)'s hooks for [Claude Code](https://claude.com/claude-code), with [Ponytail](https://github.com/DietrichGebert/ponytail)'s YAGNI/simplicity discipline and [superpowers](https://github.com/obra/superpowers)' skill library folded directly into the gate, plus a few gap-fill checks ECC never shipped, without the 887-skill / 306-agent bloat.

## Why this exists

ECC ships ~887 skills, ~306 agents, and ~29 hooks. Analysis of real session history (257 transcripts) showed the skill/agent library is almost never invoked explicitly (single digits, total, across all sessions), while a small set of *hooks* fire thousands of times and do real, load-bearing work: fact-forcing gates before edits, MCP health checks, config protection, format/typecheck batching. This repo extracts exactly that working set, drops the hooks that turned out to be no-ops or dead weight, and adds three checks ECC's own tooling was missing.

Ponytail's ladder (YAGNI first, then reuse, then minimum code) and its "lazy code without its check is unfinished" rule are baked directly into `gateguard-fact-force`'s blocking gate, not left as a persona the model can forget under context pressure - see [Karpathy + Ponytail rules, baked into the gate](#karpathy--ponytail-rules-baked-into-the-gate-not-a-separate-skillpersona) and [Strict skills: yagni, simplicity, writing](#strict-skills-yagni-simplicity-writing) below.

## What's included

| Hook | Event | What it does |
|---|---|---|
| `gateguard-fact-force` | PreToolUse (Edit/Write/MultiEdit) | Blocks the first Edit/Write per file and demands investigation (importers, existing duplicates, data schema, user instruction, **minimum/surgical scope** - see below) before allowing it |
| `suggest-compact` | PreToolUse (Edit/Write) | Suggests `/compact` at accurate context-usage thresholds |
| `config-protection` | PreToolUse (Write/Edit/MultiEdit) | Blocks modifications to linter/formatter config files; steers the agent to fix code instead of weakening configs |
| `pre-bash-dispatcher` | PreToolUse (Bash) | Consolidated Bash preflight: tmux reminders, git push reminders, commit quality, gateguard |
| `mcp-health-check` | PreToolUse/PostToolUse/PostToolUseFailure (`*`) | Checks MCP server health before calls, blocks unhealthy servers, tracks failures, attempts reconnect |
| `quality-gate` | PostToolUse (Edit/Write/MultiEdit) | Formats non-JS/TS files on edit: Biome/Prettier for json/md, `gofmt` for Go, `ruff format` for Python |
| `design-quality-check` | PostToolUse (Edit/Write/MultiEdit) | Warns when frontend edits drift toward generic, template-looking UI |
| `post-edit-accumulator` | PostToolUse (Edit/Write/MultiEdit) | Records edited JS/TS files for a single batched format+typecheck at Stop |
| `post-edit-console-warn` | PostToolUse (Edit) | Warns about `console.log` left in edited files |
| `stop-format-typecheck` | Stop | Batch-formats and typechecks (`tsc`) all JS/TS files touched this response |
| `check-console-log` | Stop | Final sweep for `console.log` across modified files |
| `doc-file-warning` | PreToolUse (Write) | Warns about non-standard documentation files |
| `session-start-bootstrap` | SessionStart | Loads prior context and detects the project's package manager |
| `pre-compact` | PreCompact | Saves an LLM-generated state summary before context gets compacted |
| `session-end-marker` | SessionEnd | Non-blocking session-end lifecycle marker |
| `pre-edit-skill-router` | PreToolUse (Edit/Write/MultiEdit) | Non-blocking: looks up the edited file's extension (or a security-sensitive path pattern) in [`scripts/config/skill-map.json`](scripts/config/skill-map.json) and suggests a relevant skill/agent as `additionalContext` (once per extension/category per session) - the model decides whether to act on it |
| `user-prompt-skill-router` | UserPromptSubmit | Non-blocking: inspects the prompt text for task-shape signals (debug/explore/document/optimize/review/test/evaluate/plan/refactor/brainstorm) and suggests a relevant skill before any file is touched, once per category per session |

### Gap-fill (not in ECC at all)

| Hook | Event | What it does |
|---|---|---|
| `python-typecheck` | PostToolUse (Edit/Write/MultiEdit) | `ruff check` (and `mypy` if configured) on edited `.py` files: ECC's `quality-gate` only formats Python, never typechecks it |
| `go-vet` | PostToolUse (Edit/Write/MultiEdit) | `go vet` scoped to the edited file's package: ECC's `quality-gate` only runs `gofmt` on Go, never vets it |
| `golangci-lint` | PostToolUse (Edit/Write/MultiEdit) | `golangci-lint run` on the edited file's package: the stricter, big-tech-standard linter tier above `go vet` |
| `shellcheck-bash` | PostToolUse (Edit/Write/MultiEdit) | `shellcheck` on edited `.sh`/`.bash` files: ECC has no shell linting at all |
| `eslint-check` | PostToolUse (Edit/Write/MultiEdit) | ESLint on edited JS/TS files: ECC's `quality-gate`/`stop-format-typecheck` only format and typecheck, never lint |
| `rust-clippy` | PostToolUse (Edit/Write/MultiEdit) | `cargo clippy` on the edited file's crate: ECC has no Rust coverage at all |
| `diff-size-nudge` | PostToolUse (Edit/Write/MultiEdit) | Warns when a single Edit/Write/MultiEdit looks larger than a surgical change should be (Ponytail: "shortest working diff wins") |
| `post-edit-source-tracker` + `stop-test-coverage` | PostToolUse + Stop | Tracks edited source files across languages; at Stop, warns once if source changed but no test-looking file was touched this response - and to invoke `claude-code-guard-hooks:verifying` before claiming the response is done (Karpathy's Goal-Driven Execution / Ponytail's "lazy code without its check is unfinished") |
| `dependency-audit` | PostToolUse (Edit/Write/MultiEdit) | Runs `npm audit`/`pip-audit`/`cargo audit`/`govulncheck` when a dependency manifest (`package.json`, `requirements.txt`, `Cargo.toml`, `go.mod`, and their lockfiles) is edited - no other hook here checks the supply chain |
| `a11y-check` | PostToolUse (Edit/Write/MultiEdit) | 4 cheap regex heuristics on edited `.jsx`/`.tsx`/`.html` (missing `alt`, unlabeled `<input>`/icon-only `<button>`, clickable `<div>` without a `role`) - `design-quality-check` flags generic UI, not accessibility |

All lint/typecheck gap-fill hooks are best-effort: they silently no-op when the underlying binary (`ruff`, `mypy`, `go`, `golangci-lint`, `shellcheck`, `eslint`, `cargo`) isn't installed or configured. `diff-size-nudge` and `stop-test-coverage` never depend on external tools: pure JS heuristics, always active.

### Karpathy + Ponytail rules, baked into the gate (not a separate skill/persona)

[andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills)' `karpathy-guidelines` skill was invoked explicitly only 3 times across 257 real sessions: opt-in skills and always-on personas (like [Ponytail](https://github.com/DietrichGebert/ponytail)) are easy to forget under context pressure because nothing blocks the tool call if they're ignored. `gateguard-fact-force` already blocks the first Edit/Write per file, so the checkable subset of both were folded directly into that blocking gate:

- **Item 2 (write)**: Ponytail's ladder, in the correct order: YAGNI first ("is this actually needed, or speculative?" - stop here if speculative), *then* the reuse check (no existing file/stdlib function/native platform feature/already-installed dependency already solves this). Earlier versions of this gate jumped straight to the reuse check without asking whether the file was needed at all.
- **Item 1 (edit)**: for edits, confirm a bug fix targets the shared root cause (all callers), not one call site.
- **Item 5**: Karpathy's Simplicity First + Surgical Changes (minimum change, no speculative abstractions, no unrelated cleanup, every line traces to the instruction). Carries Ponytail's explicit exception: don't strip input validation, error handling, security, or accessibility for the sake of "simplicity".
- **Item 6**: Ponytail's "lazy code without its check is unfinished": any branch/loop/parser/money/security-relevant change must name one runnable check (assert-based test or small script) left behind.

This is enforced, not suggested - the agent cannot proceed with the edit without addressing it. Karpathy's/Ponytail's remaining guidance (state assumptions up front, push back when a simpler approach exists, define verifiable success criteria for multi-step tasks) isn't mechanically checkable the same way at a single-file gate and is left to your project's CLAUDE.md / persona instructions.

### Enforced skill invocation (not just a suggestion)

`gateguard-fact-force`'s per-file gate was, until now, a pure self-report: the first Edit/Write per file gets denied once, and the *retry* is allowed unconditionally: nothing checks whether the model's answer to the fact-forcing prompt was actually substantive. Hooks can't force a skill to be invoked (only the model decides that) - but a hook *can* refuse to move forward until it finds evidence the invocation happened.

So before the very first Edit/Write/MultiEdit of a session, the gate now requires the [`gate-fact-verification`](skills/gate-fact-verification/SKILL.md) skill (bundled with this plugin) to actually have been invoked. It checks this by scanning the session transcript (`transcript_path`, provided in every hook's stdin payload) for a `Skill` tool_use call matching that skill name - not by trusting a retry:

1. First Edit/Write of the session → denied once, with a **combined** message: invoke `claude-code-guard-hooks:gate-fact-verification` *and* this file's facts (items 1-6), in the same deny. (Hemat: this collapses what would otherwise be two separate deny/retry cycles - skill first, then facts - into one, at no cost to enforcement strength.)
2. Model invokes the skill and answers the facts in the same turn, retries → gate finds the skill invocation in the transcript and the file already marked from step 1 → allowed straight through.
3. Every file after the first, for the rest of the session, skips the skill check entirely (already verified) and goes through its own normal one-deny-then-allow per-file gate.

If the model retries without having invoked the skill, the combined deny is skipped in favor of the plain skill-required message (no facts repeated) until the skill actually shows up in the transcript - a bare retry alone never satisfies this the way it satisfies the per-file `checked` flag.

### Bundled skills + routing (hook → next task → this plugin's own skill)

This plugin ships 19 of its own Skills (`skills/`) - not references to ECC/superpowers/Ponytail that may or may not be installed. Each was adapted from the best real match found in a full scan of ECC (277 Skills), superpowers (13 Skills), and Ponytail (6 Skills, all Ponytail-specific), condensed, and rewritten to reference this plugin's own hooks explicitly (e.g. `testing` tells you it satisfies `stop-test-coverage`; `reviewing` tells you which hooks already caught formatting/lint so you don't re-litigate them). Three routing mechanisms surface them automatically, aimed at vibe coders with a dev background and brainstorm-first builders - whatever shape the task takes, a relevant skill surfaces at the right moment instead of sitting unused in a library nobody browses:

- **`user-prompt-skill-router`** (`UserPromptSubmit`): inspects the raw prompt text for task-shape signals *before any file is touched*, covering the full dev-lifecycle, not just building. Checked in this order (specific task-stage words before the generic brainstorm catch-all), firing once per category per session:

  | Signal | Suggests |
  |---|---|
  | bug report ("...throwing an error") | `claude-code-guard-hooks:debugging` |
  | auth/payment/credentials ("implement login", "add payment") | `claude-code-guard-hooks:security-review` - checked before exploring, since it matters most before the first line is written |
  | exploration ("explore this codebase", "how does X work") | `claude-code-guard-hooks:exploring` |
  | documentation ("write docs for...") | `claude-code-guard-hooks:documenting` |
  | performance ("this is too slow...") | `claude-code-guard-hooks:optimizing` |
  | review request ("review this PR") | `claude-code-guard-hooks:reviewing` |
  | testing task ("write tests for...") | `claude-code-guard-hooks:testing` |
  | comparison ("which is better...") | `claude-code-guard-hooks:evaluating` |
  | new build ("let's build...") | `claude-code-guard-hooks:planning` |
  | refactor request | `claude-code-guard-hooks:refactoring` |
  | ready to land ("let's merge", "create a PR") | `claude-code-guard-hooks:finishing` |
  | genuinely open-ended question ("how should I...") | `claude-code-guard-hooks:brainstorming` |
- **`pre-edit-skill-router`** (`PreToolUse`, Edit/Write/MultiEdit): once you're editing an actual file, checks [`scripts/config/skill-map.json`](scripts/config/skill-map.json) for that extension *and* for security-sensitive path segments (`auth`, `payment`, `credential`, `token`, etc.) and suggests `claude-code-guard-hooks:reviewing`/`testing` (language-specific mechanical checks are already handled by this plugin's own lint hooks) or, for security-sensitive paths, `claude-code-guard-hooks:security-review`.
- **`post-edit-recap-marker` + `stop-recap-nudge`** (`PostToolUse` + `Stop`): at the end of a response that changed at least one file, suggests `claude-code-guard-hooks:recap`: a plain-language, bullet-point summary of what was actually done. Silent on responses that touched nothing.
- **`post-edit-review-marker` + `stop-review-nudge`** (`PostToolUse` + `Stop`): the other end of `gateguard-fact-force`. That gate decides whether an Edit/Write is allowed to *start*; this pair suggests `claude-code-guard-hooks:reviewing` at the *end* of the same response, once at least one file actually changed. Runs independently of the recap pair (its own marker file, so the two Stop hooks don't race over the same one).

Neither is a forced invocation - Claude Code hooks can't call a skill directly, only the model can - both are non-blocking `additionalContext` nudges, the same mechanism `suggest-compact` already uses. Both maps ship with the plugin and are the same across every project you install it in; edit `skill-map.json`, the `TASK_PATTERNS` array in `user-prompt-skill-router.js`, or the `skills/*/SKILL.md` files directly to change what gets suggested.

Not all 17 Skills go through the two prompt/file routers above. `claude-code-guard-hooks:gate-fact-verification` is invoked by `gateguard-fact-force` itself (see above). `claude-code-guard-hooks:yagni` and `claude-code-guard-hooks:simplicity` are named directly in the gate's item 2 and item 5 text. `claude-code-guard-hooks:writing` is invoked from inside `brainstorming`, `planning`, `exploring`, and `evaluating` as their closing step, not triggered on its own. `claude-code-guard-hooks:verifying` (adapted from superpowers:verification-before-completion) is suggested by `stop-test-coverage` alongside its test-coverage warning: that hook checks a test was *touched*, this skill is the discipline for actually *running* it before claiming success.

**Provenance**: `debugging` ← superpowers:systematic-debugging · `exploring` ← ecc:search-first + ecc:codebase-onboarding · `planning` ← superpowers:writing-plans · `brainstorming` ← superpowers:brainstorming · `reviewing` ← superpowers:requesting-code-review · `testing` ← superpowers:test-driven-development · `verifying` ← superpowers:verification-before-completion · `refactoring` ← ecc:orch-refine-code · `optimizing` ← ecc:benchmark-optimization-loop · `security-review` ← ecc:security-review (504 lines condensed to a checklist) · `worktrees` ← superpowers:using-git-worktrees · `finishing` ← superpowers:finishing-a-development-branch · `evaluating` and `documenting` are original to this plugin (no strong existing match found).

### Full lifecycle: pre-code, code, post-code

With `worktrees` and `finishing` added, the Skills now span the whole flow, not just the coding step itself:

- **Pre-code**: `brainstorming` → `planning` (optionally isolating in `worktrees` first) → `exploring` (reuse ladder) → `yagni` (should this exist at all).
- **Code**: `simplicity` (minimum/surgical scope) enforced by the gate, backed by per-language lint/format hooks and `diff-size-nudge`.
- **Post-code**: `testing`/`verifying` (evidence the work actually works) → `reviewing` (fresh-eyes check) → `recap` (plain-language summary) → `finishing` (merge, PR, or cleanup - and removing the `worktrees` isolation if one was used).

### Strict skills: `yagni`, `simplicity`, `writing`

Three more Skills, written in the same Iron-Law style as `debugging`/`testing`/`verifying` rather than as prose advice, directly referenced by the gate itself:

- **`yagni`** (Ponytail's ladder, rung 0): the strict test for "should this exist at all," split out of `exploring` into its own skill since it's a distinct, prior question from the reuse-ladder search. `gateguard-fact-force` item 2 now names it directly (`"see the yagni skill for the strict test"`).
- **`simplicity`** (Karpathy's Simplicity First + Surgical Changes, Ponytail's exceptions): the strict test for scope and abstraction. `gateguard-fact-force` item 5 names it directly the same way.
- **`writing`**: not a coding skill: the habit of saving `brainstorming`/`planning`/`exploring`/`evaluating` output to `.docs/YYYY-MM-DD-<topic>-<kind>.md` in the project instead of leaving a design or plan only in conversation, where it's gone the moment context compacts. All four of those skills now end with an explicit "save it" step that invokes `writing`.

## What was deliberately left out

- `cost-tracker`, `ecc-context-monitor`: confirmed false-positive/inaccurate in practice
- `governance-capture`: gated behind `ECC_GOVERNANCE_CAPTURE=1` in upstream ECC and effectively never enabled; fired thousands of times as a pure no-op
- `desktop-notify`: better handled by your own notification script
- `observe-runner`, `evaluate-session`, `ecc-metrics-bridge`, `session-activity-tracker`, `post-bash-dispatcher`: internal telemetry for ECC's own learning loop with no output back to the user

## Install

Add this repo as a marketplace, then enable the plugin:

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

All hooks share a common flag system (independent from ECC's own `ECC_*` variables, so both can be installed side by side without interfering with each other):

```bash
CCGH_HOOK_PROFILE=standard        # minimal | standard | strict (default: standard)
CCGH_DISABLED_HOOKS=post:go-vet,post:shellcheck   # comma-separated hook ids to turn off
CCGH_GATEGUARD=off                # disable just the fact-forcing gate
CCGH_DRY_RUN=1                    # preview which hooks would fire, without running them
CCGH_DIFF_SIZE_EDIT_THRESHOLD=80  # lines before diff-size-nudge warns on an Edit (default: 80)
CCGH_DIFF_SIZE_WRITE_THRESHOLD=200 # lines before diff-size-nudge warns on a Write (default: 200)
CCGH_SKILL_MAP_PATH=/path/to/your/skill-map.json  # override the default extension->skill suggestion map
```

`cargo clippy` runs on the whole crate (no reliable single-file mode), which can be slow on large Rust projects. If it's too slow, disable it with `CCGH_DISABLED_HOOKS=post:rust-clippy`.

Hook ids match the `id` field in [`hooks/hooks.json`](hooks/hooks.json).

## Benchmarks

```bash
bash benchmarks/run-benchmark.sh
```

Runs 14 scenarios across pre-code, code, and post-code, feeding real payloads straight to each hook and checking the expected suggestion/warning/gate actually fires. See [`benchmarks/README.md`](benchmarks/README.md) for the full scenario list, for disabling every other installed plugin to run a live "with vs without this plugin" comparison, and for `disable-everything.sh`/`restore-everything.sh` to capture a true stock-Claude-Code baseline with nothing installed at all.

## License

Released under the [MIT License](LICENSE). Hook implementations adapted from [ECC](https://github.com/affaan-m/ECC) (also MIT-licensed).
