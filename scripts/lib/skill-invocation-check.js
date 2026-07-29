/**
 * Detects whether a given skill was invoked (Skill tool_use) anywhere in a
 * session transcript. Used by gateguard-fact-force.js to actually enforce
 * "invoke the verification skill first" instead of just asking nicely -
 * closing the gap where the gate accepted any retry as proof of compliance.
 *
 * Only scans the tail of the transcript (default 200KB) for performance;
 * the skill invocation this checks for is expected to be recent (the model
 * invokes it in direct response to this session's own deny message).
 */

'use strict';

const { readFileTail } = require('./transcript-context');

const DEFAULT_TAIL_BYTES = 200 * 1024;

function containsToolUse(node, toolName, inputMatches) {
  if (Array.isArray(node)) {
    return node.some(item => containsToolUse(item, toolName, inputMatches));
  }
  if (node && typeof node === 'object') {
    if (node.type === 'tool_use' && node.name === toolName && (!inputMatches || inputMatches(node.input || {}))) {
      return true;
    }
    return Object.values(node).some(value => containsToolUse(value, toolName, inputMatches));
  }
  return false;
}

/**
 * Count `tool_use` records for a given tool in the transcript tail.
 *
 * A skill invocation and a question to the user are the same shape on the
 * wire - both are tool_use records - so one scanner serves both. That is
 * what makes "did you actually ask?" checkable instead of self-reported:
 * AskUserQuestion leaves a record, a question phrased in prose does not.
 *
 * @param {string} transcriptPath - Absolute path to the transcript JSONL
 * @param {string} toolName - Tool name as it appears in the record (e.g. "Skill", "AskUserQuestion")
 * @param {{tailBytes?: number, requiredSubstring?: string, inputMatches?: (input: object) => boolean}} [options]
 *   `requiredSubstring` is a cheap pre-filter on the raw line before
 *   parsing; `inputMatches` is the authoritative check on the parsed input.
 * @returns {number}
 */
function countToolUses(transcriptPath, toolName, options = {}) {
  if (typeof transcriptPath !== 'string' || !transcriptPath || !toolName) return 0;

  const { tailBytes = DEFAULT_TAIL_BYTES, requiredSubstring, inputMatches } = options;

  const tail = readFileTail(transcriptPath, tailBytes);
  if (!tail || !tail.text) return 0;

  const lines = tail.text.split('\n');
  // The first line may be a partial JSON fragment cut off by the tail read -
  // skip it (matches the pattern already used by readLatestContextTokens).
  let count = 0;
  const nameToken = `"${toolName}"`;
  for (let i = tail.truncated ? 1 : 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || !line.includes(nameToken)) continue;
    if (requiredSubstring && !line.includes(requiredSubstring)) continue;
    try {
      const entry = JSON.parse(line);
      if (containsToolUse(entry, toolName, inputMatches)) count += 1;
    } catch {
      // partial/malformed line — skip
    }
  }
  return count;
}

function countMatchingInvocations(transcriptPath, skillName, tailBytes) {
  if (!skillName) return 0;
  return countToolUses(transcriptPath, 'Skill', {
    tailBytes,
    requiredSubstring: skillName,
    inputMatches: input => input.skill === skillName
  });
}

/**
 * @param {string} transcriptPath - Absolute path to the transcript JSONL
 * @param {string} skillName - Skill identifier as passed to the Skill tool's `skill` input (e.g. "claude-code-guard-hooks:gate-fact-verification")
 * @param {number} [tailBytes] - How much of the transcript tail to scan
 * @returns {boolean}
 */
function wasSkillInvoked(transcriptPath, skillName, tailBytes = DEFAULT_TAIL_BYTES) {
  return countMatchingInvocations(transcriptPath, skillName, tailBytes) > 0;
}

/**
 * Same scan as wasSkillInvoked, but returns how many times the skill was
 * invoked instead of a boolean - lets a caller detect a *new* invocation
 * since the last time it checked (comparing counts) rather than treating
 * one historical invocation as permanent proof of compliance for every
 * check after it. Used by stop-review-nudge.js: a review invoked once
 * shouldn't silently cover edits made after that review, without a fresh
 * invocation for the expanded scope.
 * @param {string} transcriptPath - Absolute path to the transcript JSONL
 * @param {string} skillName - Skill identifier as passed to the Skill tool's `skill` input
 * @param {number} [tailBytes] - How much of the transcript tail to scan
 * @returns {number}
 */
function countSkillInvocations(transcriptPath, skillName, tailBytes = DEFAULT_TAIL_BYTES) {
  return countMatchingInvocations(transcriptPath, skillName, tailBytes);
}

/**
 * How many times the model asked the user something this session, counted
 * from AskUserQuestion tool_use records.
 *
 * This is what turns gateguard's item 7 from a self-report into a checked
 * fact. A hook can never detect that a user-only fork *exists* - that
 * classification is a judgment only the model can make - but it can state
 * whether an ask actually happened, which removes "I already asked" as an
 * answer available for free.
 *
 * @param {string} transcriptPath - Absolute path to the transcript JSONL
 * @param {number} [tailBytes] - How much of the transcript tail to scan
 * @returns {number}
 */
function countUserQuestions(transcriptPath, tailBytes = DEFAULT_TAIL_BYTES) {
  return countToolUses(transcriptPath, 'AskUserQuestion', { tailBytes });
}

module.exports = { wasSkillInvoked, countSkillInvocations, countUserQuestions, countToolUses };
