#!/usr/bin/env node
/**
 * Stop Hook: Review Nudge / Enforcement
 *
 * Requires a review when at least one Edit/Write/MultiEdit happened this
 * response - closing the loop with gateguard-fact-force, which decides
 * whether an edit is allowed to start. Triages which review is required
 * from the paths recorded by post-edit-review-marker.js:
 *
 * - Default: claude-code-guard-hooks:reviewing (one fresh-eyes reviewer) -
 *   covers what the mechanical hooks (lint, format, a11y) cannot: does this
 *   solve the actual problem, are edge cases handled, is anything missing.
 * - Escalated: claude-code-guard-hooks:adversarial-review, when this
 *   response touched a security-sensitive path (auth/payment/credential/
 *   token/etc.) or FILE_THRESHOLD-or-more files - either signal means a
 *   single reviewer's first-thing-it-notices pass is a worse bet than
 *   multiple independent, mutually-skeptical lenses.
 *
 * Rule-based, not a judgment call by the model - same "triage the diff,
 * don't ask an LLM to classify itself" approach user-prompt-skill-router.js
 * already uses for prompts.
 *
 * Profile-gated enforcement strength:
 * - standard/minimal: non-blocking - emits hookSpecificOutput.
 *   additionalContext, which Stop delivers to the model as non-error
 *   feedback while the conversation continues, so the model can act on it.
 *   Same pattern as stop-recap-nudge.js and stop-test-coverage.js. Note
 *   this is NOT interchangeable with stderr: a hook's stderr is discarded
 *   on exit 0, so a stderr-only nudge asks for a skill invocation the model
 *   is never told about, and the transcript check below then waits forever
 *   on something that was never requested.
 * - strict: blocking - two independent conditions both have to hold before
 *   the response is allowed to end:
 *   1. The required skill was invoked a NEW number of times since this
 *      hook last credited an invocation (countSkillInvocations, compared
 *      against a stored consumed count) - not just "invoked at some point
 *      in the transcript." A stale historical invocation doesn't cover
 *      edits made after it; each round of new changes needs its own fresh
 *      invocation.
 *   2. No security-sensitive file in this response still has the
 *      auth-session gap (checkFileForAuthSessionGap) - the "CLOSING FACT"
 *      warning actually gates the Stop decision instead of being asserted
 *      in prose with nothing enforcing it.
 *   A response can only be blocked CCGH_REVIEW_MAX_BLOCKS times (default
 *   3) - past that it's allowed through with a loud unreviewed warning, so
 *   a transcript-read edge case can't loop forever.
 */

'use strict';

const fs = require('fs');
const { getMarkerFile, readChangedPaths } = require('./post-edit-review-marker');
const { isSecuritySensitivePath } = require('../lib/security-sensitive-path');
const { checkFileForAuthSessionGap } = require('../lib/auth-session-gap');
const { countSkillInvocations, countUserQuestions } = require('../lib/skill-invocation-check');
const { getHookProfile } = require('../lib/hook-flags');
const { getSessionScopedTempFile, clearIfStale } = require('../lib/session-scoped-temp-file');
const { sanitizePath } = require('../lib/sanitize-path');


// Larger than skill-invocation-check's 200KB default: satisfying this
// hook's requirement can itself mean dispatching adversarial-review's own
// 2-3 concurrent reviewer agents plus a refuter per finding, whose output
// lands in the same transcript - a multi-lens review of a nontrivial diff
// can push transcript growth well past 200KB between the Skill tool_use
// record and the next Stop firing. A Stop-time check only runs once per
// response (not once per edit like a PreToolUse gate), so a larger read
// here is affordable.
const TRANSCRIPT_TAIL_BYTES = 2 * 1024 * 1024;
const BLOCK_STATE_STALE_MS = 30 * 60 * 1000;

function parseFileThreshold() {
  const raw = process.env.CCGH_ADVERSARIAL_REVIEW_FILE_THRESHOLD;
  if (raw === undefined || raw === '') return 3;
  // Number('0') || 3 would silently discard an explicit 0 override (falsy-zero
  // pitfall), and a negative value would make every response "high stakes" -
  // check validity and range explicitly instead of relying on truthiness.
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 3;
}

function parseMaxBlocks() {
  const raw = process.env.CCGH_REVIEW_MAX_BLOCKS;
  if (raw === undefined || raw === '') return 3;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 3;
}

const FILE_THRESHOLD = parseFileThreshold();
const MAX_REVIEW_BLOCKS = parseMaxBlocks();

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function getBlockCountFile() {
  return getSessionScopedTempFile('ccgh-review-blocks-');
}

// How many invocations of the required skill this hook has already
// "spent" on an earlier round of changes - compared against the current
// live count so a stale historical invocation can't cover a fresh batch
// of post-review edits it never actually saw.
function getConsumedInvocationsFile() {
  return getSessionScopedTempFile('ccgh-review-consumed-');
}

function readIntFile(file) {
  try {
    return parseInt(fs.readFileSync(file, 'utf8'), 10) || 0;
  } catch {
    return 0;
  }
}

function writeIntFile(file, n) {
  try {
    fs.writeFileSync(file, String(n), 'utf8');
  } catch {
    // best-effort
  }
}

function incrementBlockCount() {
  const file = getBlockCountFile();
  clearIfStale(file, BLOCK_STATE_STALE_MS);
  const n = readIntFile(file) + 1;
  writeIntFile(file, n);
  return n;
}

// Only clears the block counter - the consumed-invocations count must
// persist across the whole session (it's what lets a later check tell a
// stale historical invocation apart from a fresh one), so it's never
// unlinked here; it's simply overwritten via writeIntFile when a new
// invocation gets credited.
function resetBlockCount() {
  try {
    fs.unlinkSync(getBlockCountFile());
  } catch {
    // best-effort
  }
}

function blockResult(requiredSkill, safePaths, highStakes, safeSecurityPaths, reasons) {
  const scopeNote =
    safeSecurityPaths.length > 0
      ? `security-sensitive path${safeSecurityPaths.length > 1 ? 's' : ''} touched: ${safeSecurityPaths.join(', ')}`
      : `${safePaths.length} file(s) touched this response`;
  const lensNote = highStakes
    ? 'it dispatches independent correctness/security/over-engineering lenses, each finding refuted before reporting'
    : 'a fresh-eyes check for what lint/format/a11y hooks cannot catch';
  const context = `[Review] Not resolved (${scopeNote}): ${reasons.join(' ')} Invoke ${requiredSkill} (Skill tool) before this response ends - ${lensNote}. Files changed: ${safePaths.join(', ')}.`;
  return JSON.stringify({
    decision: 'block',
    reason: `Invoke ${requiredSkill} before ending (strict profile)`,
    hookSpecificOutput: { hookEventName: 'Stop', additionalContext: context }
  });
}

function run(rawInput) {
  let data = {};
  try {
    data = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput || {};
  } catch {
    data = {};
  }

  const markerFile = getMarkerFile();
  const changedPaths = readChangedPaths(markerFile);

  if (changedPaths.length === 0) return rawInput;

  const uniquePaths = [...new Set(changedPaths)];
  const securityPaths = uniquePaths.filter(isSecuritySensitivePath);
  const highStakes = securityPaths.length > 0 || uniquePaths.length >= FILE_THRESHOLD;
  const requiredSkill = highStakes ? 'claude-code-guard-hooks:adversarial-review' : 'claude-code-guard-hooks:reviewing';
  const gapFiles = securityPaths.filter(checkFileForAuthSessionGap);

  const safePaths = uniquePaths.map(sanitizePath);
  const safeSecurityPaths = securityPaths.map(sanitizePath);
  const safeGapFiles = gapFiles.map(sanitizePath);

  if (getHookProfile() === 'strict' && data.transcript_path) {
    const currentCount = countSkillInvocations(data.transcript_path, requiredSkill, TRANSCRIPT_TAIL_BYTES);
    const consumedCount = readIntFile(getConsumedInvocationsFile());
    const freshlyReviewed = currentCount > consumedCount;
    const gapResolved = gapFiles.length === 0;

    if (freshlyReviewed && gapResolved) {
      writeIntFile(getConsumedInvocationsFile(), currentCount);
      resetBlockCount();
      log(`[Review] ${requiredSkill} verified via transcript (fresh invocation since last check) - allowing.`);
      try {
        fs.unlinkSync(markerFile);
      } catch {
        // best-effort
      }
      return rawInput;
    }

    const blocks = incrementBlockCount();
    if (blocks <= MAX_REVIEW_BLOCKS) {
      // Keep the marker (don't unlink) - the next Stop firing needs the
      // same changed-paths list to re-check, since this response isn't
      // actually ending yet.
      const reasons = [];
      if (!freshlyReviewed) reasons.push(`${requiredSkill} hasn't been freshly invoked for the current changes yet.`);
      if (!gapResolved) {
        reasons.push(
          `${safeGapFiles.join(', ')} still has no visible session/token issuance on its login route - fix it now or explicitly tell the user it's deferred and why.`
        );
      }
      return blockResult(requiredSkill, safePaths, highStakes, safeSecurityPaths, reasons);
    }

    log(
      `[Review] Allowing after ${blocks - 1} block(s) without full verification - safety valve, avoiding an infinite loop. Unresolved: ${!freshlyReviewed ? `${requiredSkill} not freshly invoked` : ''}${!freshlyReviewed && !gapResolved ? '; ' : ''}${!gapResolved ? 'auth-session gap unresolved' : ''}. This response is ending UNREVIEWED.`
    );
    // Credit the current count even though we're giving up on it, so the
    // give-up state doesn't leave a permanent mismatch that re-triggers
    // blocking on the very next unrelated response.
    writeIntFile(getConsumedInvocationsFile(), currentCount);
    resetBlockCount();
  }

  try {
    fs.unlinkSync(markerFile);
  } catch {
    // best-effort
  }

  // Non-blocking path, but delivered where the model can actually read it.
  // Stop's additionalContext is documented as "non-error feedback delivered
  // to the model; the conversation continues so the model can act on it" -
  // so a nudge doesn't need decision:"block" to be heard, and shouldn't use
  // it: blocking frames a suggestion as an error and reads to the user as
  // though the assistant halted. The stderr this replaced was discarded on
  // exit 0, which meant this hook demanded a skill invocation the model was
  // never told about - a requirement nothing could have satisfied.
  const notes = [];

  if (highStakes) {
    const reason =
      safeSecurityPaths.length > 0
        ? `security-sensitive path${safeSecurityPaths.length > 1 ? 's' : ''} touched: ${safeSecurityPaths.join(', ')}`
        : `${safePaths.length} files touched this response (>= ${FILE_THRESHOLD})`;
    notes.push(
      `[Review] Escalating: ${reason}. Invoke claude-code-guard-hooks:adversarial-review instead of a single reviewer - it dispatches independent correctness/security/over-engineering lenses concurrently, then makes every finding survive a dedicated attempt to refute it before reporting. Files changed: ${safePaths.join(', ')}.`
    );

    if (safeGapFiles.length > 0) {
      notes.push(
        `[Review] CLOSING FACT — not resolved: ${safeGapFiles.join(', ')} still has a login/authenticate route with no visible session/token issuance, as of the end of this response. Before considering this task done: either fix it now (issue a session/token, add rate-limiting) or explicitly tell the user it's deferred and why. Don't end this response on a plain "done" while this is unaddressed.`
      );
    }

    // Last chance to raise a fork. gateguard-fact-force asks item 7 at the
    // first edit of each file, but a user-only fork usually surfaces during
    // the work - after that gate is already satisfied - and once the
    // response ends, an assumption made silently is indistinguishable from
    // one the user agreed to. Escalated responses only (security-sensitive
    // or multi-file): that's where a wrong guess is expensive enough to be
    // worth the interruption. See the hitl-checkpoint skill.
    const askCount = countUserQuestions(data.transcript_path, TRANSCRIPT_TAIL_BYTES);
    const askFact =
      askCount > 0
        ? `Transcript fact: AskUserQuestion was used ${askCount} time(s) this session.`
        : 'Transcript fact: AskUserQuestion was never used this session, so nothing here was actually confirmed with the user.';
    notes.push(
      `[Review] HITL check before ending: did this response settle anything only the user could decide - a preference between equally valid options, a proprietary fact, a risk-tolerance call? ${askFact} If such a fork exists, ask now via AskUserQuestion (batched, concrete options) instead of ending on a silent assumption; if you proceeded on an assumption, state it as a visible line rather than burying it. If no such fork came up, say nothing about this.`
    );
  } else {
    notes.push(
      `[Review] Files changed this response (${safePaths.join(', ')}) - invoke claude-code-guard-hooks:reviewing before considering this done. Focus on what the mechanical hooks (lint, format, a11y) cannot check: does this solve the actual problem, are edge cases handled, is anything missing.`
    );
  }

  // The marker was unlinked just above, so a conversation that continues
  // without further edits sees no changed paths on the next Stop and is
  // left alone - the nudge fires once per batch of changes, not per turn.
  return { additionalContext: notes };
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'Stop');
}

module.exports = { run };
