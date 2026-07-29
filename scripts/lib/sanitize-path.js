'use strict';

/**
 * Strip control chars (including null), bidi overrides, and newlines from a
 * file path before it's ever echoed back into a hook message or additional
 * context that gets fed to the model. Shared so every hook that displays a
 * tool_input.file_path uses the same defense - previously only
 * gateguard-fact-force.js had this, leaving other hooks that also display
 * raw file paths (e.g. stop-review-nudge.js) open to the same injection
 * surface this closes.
 */
function sanitizePath(filePath) {
  let sanitized = '';
  for (const char of String(filePath || '')) {
    const code = char.codePointAt(0);
    const isAsciiControl = code <= 0x1f || code === 0x7f;
    const isBidiOverride = (code >= 0x200e && code <= 0x200f) || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
    sanitized += isAsciiControl || isBidiOverride ? ' ' : char;
  }
  return sanitized.trim().slice(0, 500);
}

module.exports = { sanitizePath };
