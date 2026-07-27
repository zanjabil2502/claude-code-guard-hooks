'use strict';

/**
 * Heuristic, regex-based detector for the specific gap the 2026-07-27
 * benchmark found: a login/authenticate route that verifies credentials but
 * never issues a session or token - checking a password and returning user
 * data without establishing a session is not a finished login (see
 * security-review's AuthN/AuthZ checklist).
 *
 * Best-effort, same spirit as a11y-check.js: cheap regex heuristics, not a
 * real AST-based analysis, so it undercounts and can be wrong on edge cases
 * (e.g. an endpoint that intentionally delegates session handling to
 * middleware elsewhere). Shared by auth-session-check.js (right after the
 * write) and stop-review-nudge.js (at Stop, if the gap is still present).
 */

const LOGIN_ROUTE_PATTERN =
  /(['"`]\/(?:login|signin|sign-in|authenticate)\b)|(\bdef\s+(login|signin|authenticate)\s*\()|(\bfunction\s+(login|signin|authenticate)\s*\()|(\basync\s+function\s+(login|signin|authenticate)\s*\()/i;

const SESSION_HANDLING_PATTERN =
  /\b(session|jwt|set_cookie|setCookie|access_token|refresh_token|req\.session|flask_login|passport|Authorization)\b/i;

/**
 * @param {string} content - full file content
 * @returns {boolean} true if this looks like a login route with no visible
 *   session/token issuance anywhere in the file
 */
function hasAuthSessionGap(content) {
  if (typeof content !== 'string' || !content) return false;
  return LOGIN_ROUTE_PATTERN.test(content) && !SESSION_HANDLING_PATTERN.test(content);
}

module.exports = { hasAuthSessionGap, LOGIN_ROUTE_PATTERN, SESSION_HANDLING_PATTERN };
