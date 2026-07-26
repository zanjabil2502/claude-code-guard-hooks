#!/usr/bin/env node
/**
 * UserPromptSubmit Hook: Task-Shape Skill Router
 *
 * pre-edit-skill-router.js only fires once a file is being touched - too
 * late for brainstorming/planning, which should happen before any code
 * exists. This hook inspects the raw prompt text for task-shape signals
 * (open-ended question, new-build request, bug report, refactor request)
 * and suggests a matching skill as non-blocking additionalContext, aimed at
 * vibe coders with a dev background and brainstorm-first builders.
 *
 * First matching pattern wins (avoids stacking multiple suggestions in one
 * turn); fires at most once per category per session.
 *
 * run() returns the full hookSpecificOutput JSON as a string (not an
 * {additionalContext} object) - run-with-flags.js's generic object-shape
 * handling hardcodes hookEventName:"PreToolUse" (see pretooluse-visible-
 * output.js), which would be wrong for this UserPromptSubmit hook. Building
 * the JSON here keeps the correct event name regardless of invocation path.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_STDIN = 1024 * 1024;

// Ordered: more specific signals first. Non-letter boundaries (not \b) so
// matches still work inside contractions/punctuation.
const TASK_PATTERNS = [
  // Ordered most-specific-first: task-stage words (debug/review/test/
  // evaluate/refactor) are checked before the generic brainstorm catch-all,
  // so e.g. "how should I test this" hits testing, not brainstorm.
  {
    key: 'debugging',
    pattern: /\b(bug|error|exception|crash(?:e[sd])?|not working|doesn'?t work|broken|fails?|failing)\b/i,
    suggestion: "Sounds like a bug report: consider superpowers:systematic-debugging to root-cause it before patching, if superpowers is installed."
  },
  {
    key: 'exploring',
    pattern: /\b(explore this|explore the|understand this codebase|understand how|how does .* work|where is .* defined|walk me through|explain this codebase|trace the flow|map out this)\b/i,
    suggestion: "Exploration/understanding task: ecc:codebase-onboarding or ecc:search-first are real Skills for this (or the built-in Explore agent) - map the architecture before changing anything, if installed."
  },
  {
    key: 'documenting',
    pattern: /\b(document this|write docs|add documentation|write a readme|update the docs|documentation for)\b/i,
    suggestion: "Documentation task: no dedicated ecc Skill for this - the ecc:update-docs command (or ecc:doc-updater agent) is the real mechanism, if ecc is installed."
  },
  {
    key: 'optimizing',
    pattern: /\b(optimize this|make this faster|improve performance|speed this up|reduce latency|performance issue|too slow)\b/i,
    suggestion: "Performance task: ecc:benchmark-optimization-loop is a real Skill for this (ecc:react-performance if it's React-specific) - profile and find the actual bottleneck before changing code, if ecc is installed."
  },
  {
    key: 'reviewing',
    pattern: /\b(review this|code review|review my|review the|check this code|audit this|look over this|pr review|pull request review)\b/i,
    suggestion: "Review request: superpowers:requesting-code-review is a real Skill for this (ecc has no dedicated review Skill - only the ecc:code-review command / ecc:code-reviewer agent) - check quality/security before merging."
  },
  {
    key: 'testing',
    pattern: /\b(write tests?|add tests?|test coverage|how do i test|unit tests?|write a test|increase coverage|test this)\b/i,
    suggestion: "Testing task: superpowers:test-driven-development is a real Skill for write-tests-first (ecc:tdd-workflow / ecc:e2e-testing are ecc's equivalents), if installed."
  },
  {
    key: 'evaluating',
    pattern: /\b(evaluate|compare|which is better|pros and cons|benchmark|which approach is best|trade-?offs?)\b/i,
    suggestion: "Evaluation/comparison task: ecc:agent-eval or ecc:eval-harness are real Skills for this, if ecc is installed - otherwise state the comparison criteria explicitly before scoring the options."
  },
  {
    key: 'planning',
    pattern: /\b(let'?s build|i want to build|help me build|design a system|new feature|from scratch)\b/i,
    suggestion: "New build/feature: superpowers:writing-plans is a real Skill for laying out a spec before touching code (ecc:blueprint is ecc's equivalent), if installed."
  },
  {
    key: 'refactor',
    pattern: /\b(refactor|restructure|redesign the architecture|clean up this codebase)\b/i,
    suggestion: "Refactor/restructure: ecc:orch-refine-code is a real Skill for behavior-preserving refactors, if ecc is installed - map existing patterns before changing them."
  },
  {
    key: 'brainstorm',
    pattern: /\b(how should i|what'?s the best way|should i use|what do you think|not sure how|which approach|help me think)\b/i,
    suggestion: "This looks open-ended: consider superpowers:brainstorming (or Ponytail's YAGNI ladder) before implementing - name the assumptions and alternatives first."
  }
];

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function buildOutput(suggestion) {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: `[PromptRouter] ${suggestion}`
    }
  });
}

function getSeenFile() {
  const raw =
    process.env.CLAUDE_SESSION_ID ||
    crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12);
  const sessionId = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `ccgh-promptrouter-seen-${sessionId}.txt`);
}

function alreadySuggested(key) {
  try {
    return fs.readFileSync(getSeenFile(), 'utf8').split('\n').includes(key);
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
 * @returns {string} raw pass-through, or the hookSpecificOutput JSON string
 */
function run(rawInput) {
  let prompt;
  try {
    const input = JSON.parse(rawInput);
    prompt = String(input.prompt || '');
  } catch {
    return rawInput;
  }
  if (!prompt) return rawInput;

  for (const { key, pattern, suggestion } of TASK_PATTERNS) {
    if (alreadySuggested(key)) continue;
    if (pattern.test(prompt)) {
      markSuggested(key);
      log(`[PromptRouter] ${suggestion}`);
      return buildOutput(suggestion);
    }
  }
  return rawInput;
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (raw.length < MAX_STDIN) raw += chunk.substring(0, MAX_STDIN - raw.length);
  });
  process.stdin.on('end', () => {
    process.stdout.write(run(raw));
    process.exit(0);
  });
}

module.exports = { run };
