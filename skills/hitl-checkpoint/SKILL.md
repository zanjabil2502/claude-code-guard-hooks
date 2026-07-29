---
name: hitl-checkpoint
description: Use when investigation or planning surfaces a fork you cannot resolve yourself - a preference, a proprietary fact, a judgment call, an ambiguous constraint. Governs when to stop and ask the user (via AskUserQuestion) versus when to proceed on a reasonable assumption. Referenced by gateguard-fact-force and by planning/security-review/debugging when their own investigation hits this kind of fork.
license: MIT
---

# HITL Checkpoint

Silently guessing on something only the user can answer is how a confident,
wrong deliverable happens. Asking about everything is how "servant that
executes" turns into "interrogator." This is the line between the two.

## 1. Classify the gap before deciding anything

- **Self-closable** — shallow research, a file you haven't read yet, a tool
  you haven't tried, an inference from context that's already available.
  → Close it yourself. Read the file, grep the tree, check the docs. Never
  ask the user for something you can find.
- **User-only** — a proprietary fact only they know, a preference between
  equally-valid options, a business/judgment call, a constraint that's
  genuinely ambiguous and unsafe to assume. → Candidate for HITL, but run it
  through the rest of this checklist first.

## 2. Exhaust self-serve first

Before asking: did you actually read the relevant files, grep the tree,
check existing config/docs, and reason from what's already stated in the
conversation? A question you could have answered yourself is friction, not
diligence — this is `gateguard-fact-force`'s investigation discipline
applied to the *decision*, not just the *code*.

## 3. Prefer assume-and-flag when the cost of being wrong is low

If a reasonable default exists and a wrong guess is cheap to correct later,
proceed with the assumption and **say so explicitly** in the response (not
buried — a visible line: "Assuming X because Y; say so if that's wrong").
Reserve an actual stop-and-ask for gaps where a wrong guess is genuinely
costly: it changes what gets built, it's expensive to undo, or it affects
something outside this session's blast radius.

## 4. When you do ask: batch, bound, don't stall

- Use `AskUserQuestion` (or the closest equivalent tool available) — not a
  plain-text question buried in prose, which is easy to skim past.
- **Batch** — if more than one user-only gap exists, ask them together in
  one round, not one question per turn.
- **2-3 concrete options plus free-text**, not an open-ended "what do you
  want?" — a suggested default the user can just accept beats a blank page.
- **Bounded** — if a tool genuinely can't pause and wait (a hook script, a
  fully headless run), don't stall: proceed on the safest assumption, flag
  it clearly, and make it easy to correct after the fact instead of leaving
  the task half-done.

## 5. Emit it on a channel that exists

A checkpoint nobody receives is the same as no checkpoint. Two directions,
two channels, and neither of them is stderr:

- **Hook → model.** A hook that has decided clarification is needed must
  emit it as `hookSpecificOutput.additionalContext` on **stdout**, or as a
  `PreToolUse` `permissionDecisionReason` when it is denying. A hook's
  stderr is discarded on exit 0 — writing a HITL prompt there means the
  model never learns a fork was raised, and "confirm you asked" becomes a
  requirement nothing could satisfy. (`gateguard-fact-force`'s item 7 rides
  the deny channel, so it is already visible; anything added later has to
  meet the same bar.)
- **Model → user.** `AskUserQuestion`, not prose. Not a style preference: a
  question buried in a paragraph is easy to skim past, and it leaves no
  tool-call record — so nothing downstream can tell a fork that was
  genuinely raised from one that was silently assumed away.

The rule in one line: **if it is worth stopping for, it is worth emitting
where it lands.** When neither channel is available (a headless run, a
script that cannot pause), fall back to step 4's bounded behaviour —
proceed on the safest assumption and flag it loudly — rather than raising a
fork into the void.

## 6. What this is not

Not a license to ask before doing any work — the default is still "do the
work, surface assumptions inline." This checkpoint exists for the specific
moment investigation dead-ends on something genuinely user-only, not as a
routine step in every task.

## Ties into this plugin's hooks & skills

- `gateguard-fact-force`'s facts (importers, instruction, scope) are exactly
  the self-serve investigation step 2 requires before this skill's stop-and-ask
  is ever justified.
- `planning`, `security-review`, and `debugging` hit this fork often
  (architecture preferences, risk-tolerance calls, "which error is the real
  one") — each references this skill rather than repeating the classification
  logic.
- Half-enforced, and it's worth knowing which half. `gateguard-fact-force`
  asks item 7 on the first edit of every file, and it no longer takes your
  word for the part it can check: `AskUserQuestion` is a `tool_use`, so the
  gate counts the real ones in the transcript and states the count back to
  you. "I already asked" stops being an answer available for free.
  `stop-review-nudge` states the same fact again on escalated responses,
  right before the response would have ended.
  What stays a judgment call is the half no script can reach — deciding
  that a fork is *genuinely* user-only rather than something a grep would
  have settled. The gate can prove an ask happened; it can't prove one was
  warranted, or that a missing one should have been. That part is on you,
  which is what the rest of this checklist is for.
