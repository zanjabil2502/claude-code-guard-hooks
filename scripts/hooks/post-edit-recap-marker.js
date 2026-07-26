#!/usr/bin/env node
/**
 * PostToolUse Hook: Recap Marker
 *
 * Marks that at least one Edit/Write/MultiEdit happened this response, for
 * stop-recap-nudge.js to check at Stop. Deliberately just a touch-marker
 * (not a file list like post-edit-source-tracker.js) - the recap nudge
 * only needs a yes/no signal, not which files changed, and using its own
 * marker avoids racing stop-test-coverage.js over the same accumulator.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_STDIN = 1024 * 1024;

function getMarkerFile() {
  const raw =
    process.env.CLAUDE_SESSION_ID ||
    crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12);
  const sessionId = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `ccgh-recap-marker-${sessionId}.txt`);
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    const toolName = String(input.tool_name || '');
    if (toolName === 'Edit' || toolName === 'Write' || toolName === 'MultiEdit') {
      fs.writeFileSync(getMarkerFile(), '1', 'utf8');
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

module.exports = { run, getMarkerFile };
