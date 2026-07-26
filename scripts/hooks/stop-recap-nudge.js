#!/usr/bin/env node
/**
 * Stop Hook: Recap Nudge
 *
 * Suggests invoking the `recap` skill when at least one Edit/Write/
 * MultiEdit happened this response - a plain-language, bullet-point
 * summary of what was actually done. Non-blocking: writes to stderr, same
 * pattern as stop-test-coverage.js, doesn't stop the response from ending.
 */

'use strict';

const fs = require('fs');
const { getMarkerFile } = require('./post-edit-recap-marker');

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
      '[Recap] Files changed this response - invoke claude-code-guard-hooks:recap and close with a plain-language, bullet-point summary of what was actually done.'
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
