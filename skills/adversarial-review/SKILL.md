---
name: adversarial-review
description: Use for high-stakes changes (security-sensitive code, logic you're not fully confident in, pre-merge on anything expensive to get wrong) or when explicitly asked for a "deep"/"thorough"/"adversarial" review. Escalation from claude-code-guard-hooks:reviewing, not a replacement for it - reviewing stays the default post-edit suggestion.
license: MIT
---

# Adversarial Review

A single reviewer anchors on whatever it notices first and stops. This
dispatches several independent reviewers from different lenses, then makes
every finding survive a dedicated attempt to refute it — closer to what a
security audit or a release gate does than a quick fresh-eyes pass.

## When to reach for this instead of `reviewing`

| Situation | Skill |
|---|---|
| Default post-edit check, most diffs | `claude-code-guard-hooks:reviewing` (one reviewer) |
| Security-sensitive path (auth/payment/credential/token) | `adversarial-review` |
| You're not confident the change is correct | `adversarial-review` |
| Pre-merge on something expensive to get wrong | `adversarial-review` |
| User explicitly asks for "deep review", "double check this", "adversarial review" | `adversarial-review` |

## Process

1. Get the diff boundary (same as `reviewing`): the base and head SHAs, or the exact files changed this session.
2. Dispatch 2-3 independent reviewer passes **concurrently** (the `Agent` tool, or `Workflow` for a large diff) — each gets only the diff and the requirements, not your session history, and a distinct lens so they don't converge on the same three obvious issues:
   - **Correctness** — trace the actual logic against the stated requirement, including edge cases (empty input, concurrent access, error paths).
   - **Security** — run the diff against `claude-code-guard-hooks:security-review`'s checklist.
   - **Over-engineering** — run the diff against `claude-code-guard-hooks:yagni`; unnecessary abstraction is where bugs hide.
3. For every finding any lens reports, dispatch a fresh agent whose only job is to refute it: "here is a claimed bug — argue why it's not real, or confirm it is." Default to keeping a finding the refuter isn't confident is wrong.
4. Report only findings that survive step 3, ranked by severity. Discard the rest — don't surface "maybe" findings just because someone raised them.
5. Fix Critical/Important now, note Minor for later. A surviving finding still gets your own judgment before you act on it — this process cuts false positives, it doesn't replace thinking.

## Cost

Several times the tokens of `reviewing`'s single pass (3+ reviewers, plus one refuter per finding). That cost is the point for the situations above; don't make it the default `stop-review-nudge` suggestion for routine diffs.

## Ties into this plugin's hooks & skills

- Escalation from `claude-code-guard-hooks:reviewing` — that skill's dispatch-a-reviewer step is this skill's step 2 run once instead of three times with lenses.
- `claude-code-guard-hooks:security-review` supplies the checklist the security lens reviews against.
- `claude-code-guard-hooks:yagni` supplies the standard the over-engineering lens reviews against.
- Not wired into any hook's auto-suggestion — invoke it explicitly, or self-escalate from `reviewing` when the diff matches the table above.
