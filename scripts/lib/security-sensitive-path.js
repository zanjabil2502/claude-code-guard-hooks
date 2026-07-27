'use strict';

/**
 * Shared security-sensitive path detection, used by pre-edit-skill-router.js
 * (suggest security-review before editing) and stop-review-nudge.js
 * (escalate to adversarial-review after editing) so both sides of the same
 * signal can't drift apart.
 *
 * \b treats "_" as a word character, so it misses "auth_handler.py" - use
 * non-letter boundaries instead so snake_case/kebab-case paths match.
 */
const SECURITY_PATH_PATTERN = /(?:^|[^a-zA-Z])(auth|login|session|password|credential|secret|token|payment|billing|checkout|stripe|encrypt|crypto)(?:[^a-zA-Z]|$)/i;

function isSecuritySensitivePath(filePath) {
  return typeof filePath === 'string' && SECURITY_PATH_PATTERN.test(filePath);
}

module.exports = { SECURITY_PATH_PATTERN, isSecuritySensitivePath };
