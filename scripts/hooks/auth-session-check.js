#!/usr/bin/env node
/**
 * Auth Session Gap Check (PostToolUse - Edit/Write/MultiEdit)
 *
 * Gap-fill for a specific, previously-benchmarked failure: security-review's
 * checklist explicitly asks for session/token issuance on login, but a
 * skill is a suggestion, not enforcement - the 2026-07-27 benchmark showed
 * the checklist text alone didn't change what got written. This hook is
 * the "fakta hasil" (result-facts) checkpoint: after a security-sensitive
 * file is written, actually read it back and flag the gap if it's still
 * there, instead of only asking about it before the write.
 *
 * Only runs on security-sensitive paths (scripts/lib/security-sensitive-path.js)
 * to stay narrow - reads the file back from disk so it works for Edit and
 * MultiEdit too, not just Write (matches a11y-check.js's pattern).
 */

'use strict';

const { isSecuritySensitivePath } = require('../lib/security-sensitive-path');
const { checkFileForAuthSessionGap } = require('../lib/auth-session-gap');


function checkFile(filePath) {
  if (!filePath || !isSecuritySensitivePath(filePath)) return '';
  if (!checkFileForAuthSessionGap(filePath)) return '';

  return `[AuthSessionCheck] ${filePath} looks like a login/authenticate route with no visible session/token issuance (no session, jwt, cookie, or Authorization handling found in the file). Verifying a password and returning user data isn't a finished login - see claude-code-guard-hooks:security-review's AuthN/AuthZ checklist. If session handling genuinely lives elsewhere (middleware, a decorator), say so explicitly rather than leaving it unaddressed.`;
}

function run(rawInput) {
  let finding = '';
  try {
    const input = JSON.parse(rawInput);
    finding = checkFile(String(input.tool_input?.file_path || ''));
  } catch {
    // Ignore parse errors.
  }

  // Returned as additionalContext rather than written to stderr: a hook's
  // stderr never reaches the model on exit 0, so the entire point of
  // reading the file back - telling the model the gap survived the write -
  // was being dropped. Only hookSpecificOutput.additionalContext is
  // injected into context; run-with-flags.js stamps the hookEventName.
  return finding ? { additionalContext: [finding] } : rawInput;
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'PostToolUse');
}

module.exports = { run };
