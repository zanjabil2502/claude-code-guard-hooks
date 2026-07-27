# Benchmarks

Two ways to compare "with claude-code-guard-hooks" against "without":

1. **Synthetic harness** (`run-benchmark.sh`): feeds real payloads directly to each hook script, no live Claude Code session needed. Fast, deterministic, good for CI or a quick sanity check after editing a hook.
2. **Live A/B session**: run the exact same prompts/edits inside two real Claude Code sessions, one with every other plugin disabled and only this one active, one with this plugin disabled. Slower, but it's the real thing - it shows what the model actually does with the suggestions, not just whether a hook fired.

## 1. Synthetic harness

```bash
bash benchmarks/run-benchmark.sh              # all 14 scenarios
bash benchmarks/run-benchmark.sh pre-code      # just the 5 pre-code scenarios
bash benchmarks/run-benchmark.sh code          # just the 6 code scenarios
bash benchmarks/run-benchmark.sh post-code     # just the 3 post-code scenarios
```

Runs the scenarios in [`scenarios.json`](scenarios.json) (14 automated + 1 documented-but-manual, see below) covering all three phases: pre-code (`UserPromptSubmit` routing), code (the gate, lint hooks, diff-size, security-path routing, accessibility), and post-code (recap/review/test-coverage nudges). Exits non-zero if anything fails. Each invocation (whole run or a single `--phase`) uses its own temp directory and session id, so running phases one at a time gives identical results to running them all together - useful for isolating a failure to one phase, or for reviewing a phase's results before moving to the next.

`code-06-dependency-manifest` isn't automated - it needs a real `npm audit` network call. Run it by hand if you want to verify it:

```bash
mkdir -p /tmp/dep-test && cd /tmp/dep-test
echo '{"name":"test","version":"1.0.0","dependencies":{}}' > package.json
echo '{"tool_name":"Write","tool_input":{"file_path":"'"$PWD"'/package.json"}}' \
  | node /path/to/claude-code-guard-hooks/scripts/hooks/dependency-audit.js
```

Every scenario's "without plugin" comparison is the same: the hook file doesn't exist if the plugin isn't installed, so nothing runs and nothing is checked. The harness only demonstrates the "with plugin" side because there's no meaningful "without" execution to show - that's the point being measured.

## 2. Live A/B session

To isolate this plugin's effect from every other plugin you have installed, disable everything else in `~/.claude/settings.json` for the comparison run, then re-enable afterward:

**Disable everything except claude-code-guard-hooks:**

```bash
cp ~/.claude/settings.json ~/.claude/settings.json.bak
python3 -c "
import json
path = '$HOME/.claude/settings.json'
with open(path) as f:
    s = json.load(f)
for name in list(s.get('enabledPlugins', {}).keys()):
    s['enabledPlugins'][name] = name.startswith('claude-code-guard-hooks@')
with open(path, 'w') as f:
    json.dump(s, f, indent=2)
"
```

**Restore afterward:**

```bash
cp ~/.claude/settings.json.bak ~/.claude/settings.json
```

Then run the same prompt or task in two sessions (one before disabling, one after, or two separate `--project-dir` sandboxes) and compare:

- Does the "without" session ever suggest a skill, or just proceed straight to editing?
- Does `gateguard-fact-force` block the first Edit/Write in the "without" session? (It won't - nothing else installed ships an equivalent gate that verifies skill invocation via the transcript.)
- Does anything warn about missing tests, accessibility, or dependency vulnerabilities in the "without" session?

## Scenario coverage

| Phase | Scenarios | What's being measured |
|---|---|---|
| Pre-code | 5 | Does a relevant skill get suggested before any file is touched, based on prompt text alone? |
| Code | 7 | Does the gate block investigation-free edits, do language lint hooks fire, does a security-sensitive path get flagged, does accessibility get checked? |
| Post-code | 3 | Does the response close with a recap suggestion, a review suggestion, and a test-coverage warning if applicable? |

Add new scenarios by extending `scenarios.json` and, if you want it automated, a matching block in `run-benchmark.sh` - both are meant to be read together, not just the JSON alone.
