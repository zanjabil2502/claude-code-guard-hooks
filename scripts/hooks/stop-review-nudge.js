#!/usr/bin/env node
/**
 * Stop Hook: Review Nudge
 *
 * Suggests a review when at least one Edit/Write/MultiEdit happened this
 * response - closing the loop with gateguard-fact-force, which decides
 * whether an edit is allowed to start. Triages which review to suggest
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
 * Non-blocking: writes to stderr, same pattern as stop-recap-nudge.js and
 * stop-test-coverage.js, doesn't stop the response from ending.
 */

'use strict';

const fs = require('fs');
const { getMarkerFile, readChangedPaths } = require('./post-edit-review-marker');
const { isSecuritySensitivePath } = require('../lib/security-sensitive-path');
const { hasAuthSessionGap } = require('../lib/auth-session-gap');

const MAX_STDIN = 1024 * 1024;
const FILE_THRESHOLD = Number(process.env.CCGH_ADVERSARIAL_REVIEW_FILE_THRESHOLD) || 3;

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function run(rawInput) {
  const markerFile = getMarkerFile();
  const changedPaths = readChangedPaths(markerFile);
  try {
    fs.unlinkSync(markerFile);
  } catch {
    // best-effort
  }

  if (changedPaths.length === 0) return rawInput;

  const uniquePaths = [...new Set(changedPaths)];
  const securityPaths = uniquePaths.filter(isSecuritySensitivePath);
  const highStakes = securityPaths.length > 0 || uniquePaths.length >= FILE_THRESHOLD;

  if (highStakes) {
    const reason =
      securityPaths.length > 0
        ? `security-sensitive path${securityPaths.length > 1 ? 's' : ''} touched: ${securityPaths.join(', ')}`
        : `${uniquePaths.length} files touched this response (>= ${FILE_THRESHOLD})`;
    log(
      `[Review] Escalating: ${reason}. Invoke claude-code-guard-hooks:adversarial-review instead of a single reviewer - it dispatches independent correctness/security/over-engineering lenses concurrently, then makes every finding survive a dedicated attempt to refute it before reporting. Files changed: ${uniquePaths.join(', ')}.`
    );

    const gapFiles = securityPaths.filter(p => {
      try {
        return hasAuthSessionGap(fs.readFileSync(p, 'utf8'));
      } catch {
        return false;
      }
    });
    if (gapFiles.length > 0) {
      log(
        `[Review] CLOSING FACT — not resolved: ${gapFiles.join(', ')} still has a login/authenticate route with no visible session/token issuance, as of the end of this response. Before considering this task done: either fix it now (issue a session/token, add rate-limiting) or explicitly tell the user it's deferred and why. Don't end this response on a plain "done" while this is unaddressed.`
      );
    }
  } else {
    log(
      `[Review] Files changed this response (${uniquePaths.join(', ')}) - invoke claude-code-guard-hooks:reviewing before considering this done. Focus on what the mechanical hooks (lint, format, a11y) cannot check: does this solve the actual problem, are edge cases handled, is anything missing.`
    );
  }

  return rawInput;
}

if (require.main === module) {
  let data = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (data.length < MAX_STDIN) data += chunk.substring(0, MAX_STDIN - data.length);
  });
  process.stdin.on('end', () => {
    process.stdout.write(run(data));
    process.exit(0);
  });
}

module.exports = { run };
