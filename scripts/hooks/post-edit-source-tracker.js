#!/usr/bin/env node
/**
 * PostToolUse Hook: Accumulate edited source file paths for the Stop-time
 * test-coverage nudge (stop-test-coverage.js).
 *
 * Mirrors post-edit-accumulator.js's session-scoped temp-file pattern, but
 * tracks a broader, language-agnostic set of source extensions (not just
 * JS/TS) since this feeds a cross-language check.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_STDIN = 1024 * 1024;
const SOURCE_EXT = /\.(js|jsx|ts|tsx|mjs|cjs|py|go|rs|java|kt|rb|php|c|cc|cpp|h|hpp|cs|swift)$/i;

function getAccumFile() {
  const raw =
    process.env.CLAUDE_SESSION_ID ||
    crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12);
  const sessionId = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `ccgh-sourcefiles-${sessionId}.txt`);
}

function appendPath(filePath) {
  if (filePath && SOURCE_EXT.test(filePath)) {
    fs.appendFileSync(getAccumFile(), filePath + '\n', 'utf8');
  }
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    appendPath(input.tool_input?.file_path);
    const edits = input.tool_input?.edits;
    if (Array.isArray(edits)) {
      for (const edit of edits) appendPath(edit?.file_path);
    }
  } catch {
    // Invalid input — pass through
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

module.exports = { run, getAccumFile };
