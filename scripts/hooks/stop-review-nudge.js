#!/usr/bin/env node
/**
 * Stop Hook: Review Nudge
 *
 * Suggests invoking the `reviewing` skill when at least one Edit/Write/
 * MultiEdit happened this response - dispatch a fresh-eyes reviewer for
 * what this plugin's mechanical hooks can't catch (design, edge cases,
 * missing pieces). Pairs with gateguard-fact-force: that gate decides
 * whether an edit is allowed to start, this hook closes the loop by
 * suggesting a review of what actually got written.
 *
 * Non-blocking: writes to stderr, same pattern as stop-recap-nudge.js and
 * stop-test-coverage.js, doesn't stop the response from ending.
 */

'use strict';

const fs = require('fs');
const { getMarkerFile } = require('./post-edit-review-marker');

const MAX_STDIN = 1024 * 1024;

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function run(rawInput) {
  const markerFile = getMarkerFile();
  const changed = fs.existsSync(markerFile);
  try {
    fs.unlinkSync(markerFile);
  } catch {
    // best-effort
  }

  if (changed) {
    log(
      '[Review] Files changed this response - invoke claude-code-guard-hooks:reviewing before considering this done. Focus on what the mechanical hooks (lint, format, a11y) cannot check: does this solve the actual problem, are edge cases handled, is anything missing.'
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
