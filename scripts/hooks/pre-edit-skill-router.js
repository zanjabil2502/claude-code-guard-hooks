#!/usr/bin/env node
/**
 * PreToolUse Hook: Skill Router
 *
 * Non-blocking. Looks up the edited file's extension in skill-map.json and
 * injects a suggestion (which skill/agent is relevant for this kind of
 * file) as hookSpecificOutput.additionalContext - same mechanism
 * suggest-compact.js already uses. The tool call always proceeds; the model
 * decides whether to act on the suggestion.
 *
 * Fires at most once per extension per session (session-scoped state file,
 * same pattern as post-edit-source-tracker.js) to avoid repeating the same
 * suggestion on every edit of files sharing an extension.
 *
 * run() is a pure function - it returns either the raw input string (no
 * suggestion) or { additionalContext } (suggestion), matching the object
 * shape run-with-flags.js's resolveHookResult() already knows how to turn
 * into hookSpecificOutput JSON via buildPreToolUseAdditionalContext. It
 * never writes to stdout itself, so it behaves identically whether invoked
 * via require() (run-with-flags.js) or directly over stdin (below).
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildPreToolUseAdditionalContext } = require('./pretooluse-visible-output');

const MAX_STDIN = 1024 * 1024;
const DEFAULT_MAP_PATH = path.join(__dirname, '..', 'config', 'skill-map.json');

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function loadSkillMap() {
  const mapPath = process.env.CCGH_SKILL_MAP_PATH || DEFAULT_MAP_PATH;
  try {
    const raw = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
    delete raw._comment;
    return raw;
  } catch {
    return {};
  }
}

function getSeenFile() {
  const raw =
    process.env.CLAUDE_SESSION_ID ||
    crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12);
  const sessionId = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `ccgh-skillrouter-seen-${sessionId}.txt`);
}

function alreadySuggested(key) {
  try {
    const seen = fs.readFileSync(getSeenFile(), 'utf8').split('\n');
    return seen.includes(key);
  } catch {
    return false;
  }
}

function markSuggested(key) {
  try {
    fs.appendFileSync(getSeenFile(), key + '\n', 'utf8');
  } catch {
    // best-effort
  }
}

/**
 * @param {string} rawInput - Raw JSON string from stdin
 * @returns {string | { additionalContext: string }} raw pass-through, or a
 *   suggestion object for the caller to render into hookSpecificOutput JSON
 */
// \b treats "_" as a word character, so it misses "auth_handler.py" -
// use non-letter boundaries instead so snake_case/kebab-case paths match.
const SECURITY_PATH_PATTERN = /(?:^|[^a-zA-Z])(auth|login|session|password|credential|secret|token|payment|billing|checkout|stripe|encrypt|crypto)(?:[^a-zA-Z]|$)/i;

function run(rawInput) {
  let filePath;
  try {
    const input = JSON.parse(rawInput);
    filePath = String(input.tool_input?.file_path || '');
  } catch {
    return rawInput;
  }
  if (!filePath) return rawInput;

  const skillMap = loadSkillMap();
  const ext = path.extname(filePath).toLowerCase();

  // Security-sensitive path check runs independently of the extension
  // lookup below — it's a distinct signal (what the file touches, not what
  // language it's in), so it gets its own once-per-session key.
  if (SECURITY_PATH_PATTERN.test(filePath) && !alreadySuggested('security-sensitive') && skillMap['security-sensitive']) {
    markSuggested('security-sensitive');
    log(`[SkillRouter] ${skillMap['security-sensitive']}`);
    return { additionalContext: `[SkillRouter] ${skillMap['security-sensitive']}` };
  }

  if (!ext || alreadySuggested(ext)) return rawInput;

  const suggestion = skillMap[ext];
  if (!suggestion) return rawInput;

  markSuggested(ext);
  log(`[SkillRouter] ${suggestion}`);
  return { additionalContext: `[SkillRouter] ${suggestion}` };
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (raw.length < MAX_STDIN) raw += chunk.substring(0, MAX_STDIN - raw.length);
  });
  process.stdin.on('end', () => {
    const result = run(raw);
    if (typeof result === 'string') {
      process.stdout.write(result);
    } else if (result && typeof result === 'object' && result.additionalContext) {
      process.stdout.write(buildPreToolUseAdditionalContext(result.additionalContext));
    } else {
      process.stdout.write(raw);
    }
    process.exit(0);
  });
}

module.exports = { run };
