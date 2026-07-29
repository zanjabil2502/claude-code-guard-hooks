#!/usr/bin/env node
/**
 * PostToolUse Hook: Review Marker
 *
 * Records the path of every Edit/Write/MultiEdit this response, for
 * stop-review-nudge.js to check at Stop. gateguard-fact-force decides
 * whether an edit is allowed to START; this is the matching signal for the
 * hook that suggests a review at the END, after the edit actually happened.
 * The recorded paths also let stop-review-nudge.js decide whether a single
 * generic reviewer is enough or the diff is high-stakes enough (a
 * security-sensitive path, or several files touched) to escalate straight
 * to the adversarial-review skill instead.
 *
 * Uses its own marker file (not post-edit-recap-marker.js's) so the two
 * Stop hooks that consume it don't race over which one unlinks it first.
 */

'use strict';

const fs = require('fs');
const { getSessionScopedTempFile, clearIfStale } = require('../lib/session-scoped-temp-file');

const MAX_STDIN = 1024 * 1024;
// A marker older than this is assumed to be leftover from a response whose
// Stop-time cleanup never ran (session aborted mid-response) - cleared before
// the next response's paths are appended, instead of accumulating forever.
// 30 minutes, not 10: stop-review-nudge.js can deliberately keep this same
// marker alive across a strict-mode block/retry while adversarial-review
// runs (2-3 reviewer subagents, a refuter per finding, then fixing Critical
// findings) - a review taking longer than 10 minutes shouldn't have its
// marker wiped out from under that in-flight retry.
const STALE_MARKER_MS = 30 * 60 * 1000;

function getMarkerFile() {
  return getSessionScopedTempFile('ccgh-review-marker-');
}

// Recorded when a qualifying tool fired but carried no usable file_path -
// readChangedPaths filters out blank lines, so an empty append would vanish
// entirely and leave changedPaths as if nothing happened at all. This keeps
// "a qualifying tool fired" true even when "which path" is unknown.
const UNKNOWN_FILE_PLACEHOLDER = '(unknown file)';

function appendPath(filePath) {
  const markerFile = getMarkerFile();
  clearIfStale(markerFile, STALE_MARKER_MS);
  fs.appendFileSync(markerFile, (filePath || UNKNOWN_FILE_PLACEHOLDER) + '\n', 'utf8');
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    const toolName = String(input.tool_name || '');
    if (toolName === 'Edit' || toolName === 'Write' || toolName === 'MultiEdit') {
      // MultiEdit carries one file_path at the top level, shared by every
      // entry in tool_input.edits - the edits themselves don't carry their
      // own file_path, so there's nothing further to collect from them.
      appendPath(input.tool_input?.file_path);
    }
  } catch {
    // Invalid input — pass through
  }
  return rawInput;
}

function readChangedPaths(markerFile) {
  try {
    return fs
      .readFileSync(markerFile, 'utf8')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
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

module.exports = { run, getMarkerFile, readChangedPaths };
