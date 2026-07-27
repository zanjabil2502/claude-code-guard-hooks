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

const fs = require('fs');
const { isSecuritySensitivePath } = require('../lib/security-sensitive-path');
const { hasAuthSessionGap } = require('../lib/auth-session-gap');

const MAX_STDIN = 1024 * 1024;

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function checkFile(filePath) {
  if (!filePath || !isSecuritySensitivePath(filePath) || !fs.existsSync(filePath)) return;

  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return;
  }

  if (hasAuthSessionGap(content)) {
    log(
      `[AuthSessionCheck] ${filePath} looks like a login/authenticate route with no visible session/token issuance (no session, jwt, cookie, or Authorization handling found in the file). Verifying a password and returning user data isn't a finished login - see claude-code-guard-hooks:security-review's AuthN/AuthZ checklist. If this is intentional (session handling lives in middleware elsewhere), ignore this.`
    );
  }
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    checkFile(String(input.tool_input?.file_path || ''));
  } catch {
    // Ignore parse errors.
  }
  return rawInput;
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (raw.length < MAX_STDIN) raw += chunk.substring(0, MAX_STDIN - raw.length);
  });
  process.stdin.on('end', () => {
    process.stdout.write(run(raw));
  });
}

module.exports = { run };
