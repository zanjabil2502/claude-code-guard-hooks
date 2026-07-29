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

// Route registration whose path *ends* in a login/signin/authenticate segment
// - matches router.post('/api/auth/login', ...) and Flask's @app.route('/login',
// methods=['POST']) regardless of any path prefix or handler shape (named
// function, arrow function, etc. - the handler itself is never inspected).
// Requires an HTTP-method-ish call (post/put/route) immediately before the
// string so a bare reference like res.redirect('/login') doesn't count as a
// login route - that's the login *page*, not the endpoint that processes it.
// Falls back to named-function and arrow-const styles for cases with no
// visible route-registration call in the same file.
const LOGIN_ROUTE_PATTERN = new RegExp(
  [
    String.raw`\.(?:post|put|route)\s*\(\s*['"\x60][^'"\x60]*\/(?:login|signin|sign-in|authenticate)(?:['"\x60]|\/)`,
    String.raw`\b(?:def|function|async\s+function)\s+(?:login|signin|authenticate)\s*\(`,
    String.raw`\b(?:const|let|var)\s+(?:login|signin|authenticate)\s*=\s*(?:async\s*)?\(`,
  ].join('|'),
  'i'
);

// Session/token issuance signals. `session` alone is excluded when it's an
// ORM handle (SQLAlchemy's ubiquitous `db.session.commit()`/`.add()`/etc.)
// rather than actual session state being set. Token/cookie identifiers accept
// both snake_case and camelCase (accessToken and access_token both count).
// No trailing `\b` on session/jwt/Authorization - underscore is a word
// character, so `\bsession\b` never matches inside `session_token` and
// `\bjwt\b` never matches inside `create_jwt`; only the leading boundary is
// needed to avoid matching inside an unrelated word like "obsession".
const SESSION_HANDLING_PATTERN =
  /\b(?<!db\.)session(?!\s*\.\s*(?:commit|add|query|delete|rollback|flush|close|begin|merge|refresh)\b)|\bjwt|set[-_]?cookie|access[-_]?token|refresh[-_]?token|flask_login|passport|\bAuthorization/i;

/**
 * @param {string} content - full file content
 * @returns {boolean} true if this looks like a login route with no visible
 *   session/token issuance anywhere in the file
 */
function hasAuthSessionGap(content) {
  if (typeof content !== 'string' || !content) return false;
  return LOGIN_ROUTE_PATTERN.test(content) && !SESSION_HANDLING_PATTERN.test(content);
}

/**
 * Read filePath from disk and run hasAuthSessionGap against it - shared by
 * auth-session-check.js and stop-review-nudge.js so the "does this file still
 * exist / is it readable" handling can't drift between the two call sites.
 * @param {string} filePath
 * @returns {boolean} false (never throws) if the file is missing or unreadable
 */
function checkFileForAuthSessionGap(filePath) {
  if (!filePath) return false;
  try {
    const fs = require('fs');
    if (!fs.existsSync(filePath)) return false;
    return hasAuthSessionGap(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return false;
  }
}

module.exports = {
  hasAuthSessionGap,
  checkFileForAuthSessionGap,
  LOGIN_ROUTE_PATTERN,
  SESSION_HANDLING_PATTERN,
};
