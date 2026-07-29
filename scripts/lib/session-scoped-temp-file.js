'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Derive a session-scoped tmp file path: prefix + a sanitized session id
 * (falling back to a hash of cwd when CLAUDE_SESSION_ID isn't set, e.g. on
 * hosts that don't provide it). Shared by every hook that needs one small
 * piece of per-session state (a marker, a counter) - was previously
 * reimplemented statement-for-statement in both post-edit-review-marker.js
 * and stop-review-nudge.js.
 */
function getSessionScopedTempFile(prefix) {
  const raw =
    process.env.CLAUDE_SESSION_ID ||
    crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12);
  const sessionId = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `${prefix}${sessionId}.txt`);
}

/**
 * Delete filePath if its mtime is older than maxAgeMs - best-effort cleanup
 * for state left over from a response/session that never reached its own
 * cleanup step (e.g. aborted mid-response). No-op if the file is missing.
 */
function clearIfStale(filePath, maxAgeMs) {
  try {
    const stat = fs.statSync(filePath);
    if (Date.now() - stat.mtimeMs > maxAgeMs) fs.unlinkSync(filePath);
  } catch {
    // doesn't exist yet - nothing to clear
  }
}

module.exports = { getSessionScopedTempFile, clearIfStale };
