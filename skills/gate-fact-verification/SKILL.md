---
name: gate-fact-verification
description: Use when gateguard-fact-force denies an Edit/Write/MultiEdit and asks you to present facts before proceeding. Walks through verifying each fact with an actual tool call instead of asserting it from memory.
license: MIT
---

# Gate Fact Verification

`gateguard-fact-force` blocks the first Edit/Write/MultiEdit on a file and asks for facts (importers, reuse check, data schema, minimum/surgical scope, a runnable check). This skill is the checklist for actually verifying each one - not just writing prose that sounds right.

For each item the gate asked for, do the corresponding check before answering:

1. **Importers/callers** — run Grep for the file's basename or export names across the tree. Don't guess from memory; if the search comes back empty, say so explicitly (it's evidence the file is new, not proof you didn't check).
2. **YAGNI (write) / root cause (edit)** — for a new file: state in one line why this instruction cannot be satisfied by editing an existing file. For an edit that's a bug fix: Grep every caller of the function being touched; confirm the fix belongs where all callers converge, not in one call site.
3. **Reuse ladder** — before writing new code, check in order: existing code in this repo → language stdlib → native platform/OS feature → a dependency already in `package.json`/`requirements.txt`/`go.mod`/`Cargo.toml`. Only proceed past a rung if it genuinely doesn't cover the need.
4. **Data schema** — if the file reads/writes structured data, open a real (redacted) sample or the type/schema definition. Don't invent field names.
5. **Minimum/surgical scope** — list every line you're about to add or change. For each one, name the part of the user's instruction it traces back to. Any line that doesn't trace to the instruction gets cut, unless it's input validation, error handling for a real failure mode, security, or accessibility - those stay regardless of scope.
6. **Runnable check** — only required if this touches a branch, loop, parser, or a money/security-relevant path. Name the specific assert/test you will add or run, not just "I'll be careful."

Answer with what you actually found, not what you expect to find. Then retry the Edit/Write.
