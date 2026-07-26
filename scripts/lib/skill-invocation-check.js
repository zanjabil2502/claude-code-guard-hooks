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

function containsSkillInvocation(node, skillName) {
  if (Array.isArray(node)) {
    return node.some(item => containsSkillInvocation(item, skillName));
  }
  if (node && typeof node === 'object') {
    if (node.type === 'tool_use' && node.name === 'Skill' && node.input && node.input.skill === skillName) {
      return true;
    }
    return Object.values(node).some(value => containsSkillInvocation(value, skillName));
  }
  return false;
}

/**
 * @param {string} transcriptPath - Absolute path to the transcript JSONL
 * @param {string} skillName - Skill identifier as passed to the Skill tool's `skill` input (e.g. "claude-code-guard-hooks:gate-fact-verification")
 * @param {number} [tailBytes] - How much of the transcript tail to scan
 * @returns {boolean}
 */
function wasSkillInvoked(transcriptPath, skillName, tailBytes = DEFAULT_TAIL_BYTES) {
  if (typeof transcriptPath !== 'string' || !transcriptPath || !skillName) return false;

  const tail = readFileTail(transcriptPath, tailBytes);
  if (!tail || !tail.text) return false;

  const lines = tail.text.split('\n');
  // The first line may be a partial JSON fragment cut off by the tail read -
  // skip it (matches the pattern already used by readLatestContextTokens).
  for (let i = tail.truncated ? 1 : 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || !line.includes('"Skill"') || !line.includes(skillName)) continue;
    try {
      const entry = JSON.parse(line);
      if (containsSkillInvocation(entry, skillName)) return true;
    } catch {
      // partial/malformed line — skip
    }
  }
  return false;
}

module.exports = { wasSkillInvoked };
