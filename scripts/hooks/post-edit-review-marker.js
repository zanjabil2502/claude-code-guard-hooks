#!/usr/bin/env node
/**
 * PostToolUse Hook: Review Marker
 *
 * Marks that at least one Edit/Write/MultiEdit happened this response, for
 * stop-review-nudge.js to check at Stop. gateguard-fact-force decides
 * whether an edit is allowed to START; this is the matching signal for the
 * hook that suggests a review at the END, after the edit actually happened.
 *
 * Uses its own marker file (not post-edit-recap-marker.js's) so the two
 * Stop hooks that consume it don't race over which one unlinks it first.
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
  return path.join(os.tmpdir(), `ccgh-review-marker-${sessionId}.txt`);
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
