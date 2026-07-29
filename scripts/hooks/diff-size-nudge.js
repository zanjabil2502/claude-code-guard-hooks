#!/usr/bin/env node
/**
 * Diff Size Nudge Hook (Ponytail gap-fill)
 *
 * Ponytail: "Fewest files possible. Shortest working diff wins." This hook
 * measures the size of each Edit/Write/MultiEdit and warns (never blocks)
 * when a single tool call looks larger than a surgical change should be -
 * a lever for keeping diffs (and the tokens spent reviewing them) small.
 *
 * Best-effort heuristic, not a precise diff: Edit/MultiEdit measure
 * max(old_string lines, new_string lines) per edit; Write measures total
 * content lines. Thresholds are deliberately generous to avoid noise on
 * legitimate large-but-necessary changes.
 */

'use strict';

const EDIT_THRESHOLD = Number(process.env.CCGH_DIFF_SIZE_EDIT_THRESHOLD) || 80;
const WRITE_THRESHOLD = Number(process.env.CCGH_DIFF_SIZE_WRITE_THRESHOLD) || 200;

function lineCount(str) {
  return typeof str === 'string' && str.length > 0 ? str.split('\n').length : 0;
}

function checkEdit(filePath, oldString, newString) {
  const size = Math.max(lineCount(oldString), lineCount(newString));
  if (size <= EDIT_THRESHOLD) return '';
  return `[DiffSize] Edit to ${filePath} touches ~${size} lines (threshold ${EDIT_THRESHOLD}). Consider whether this could be split into smaller surgical edits.`;
}

function checkWrite(filePath, content) {
  const size = lineCount(content);
  if (size <= WRITE_THRESHOLD) return '';
  return `[DiffSize] Write to ${filePath} is ~${size} lines (threshold ${WRITE_THRESHOLD}). Confirm the reuse ladder was checked (existing code/stdlib/dependency) before writing this much new code.`;
}

function run(rawInput) {
  let note = '';
  try {
    const input = JSON.parse(rawInput);
    const toolInput = input.tool_input || {};
    const toolName = String(input.tool_name || '');

    if (toolName === 'Edit') {
      note = checkEdit(toolInput.file_path, toolInput.old_string, toolInput.new_string);
    } else if (toolName === 'MultiEdit' && Array.isArray(toolInput.edits)) {
      let total = 0;
      for (const edit of toolInput.edits) {
        total += Math.max(lineCount(edit?.old_string), lineCount(edit?.new_string));
      }
      if (total > EDIT_THRESHOLD * 1.5) {
        note = `[DiffSize] MultiEdit on ${toolInput.file_path} touches ~${total} lines across ${toolInput.edits.length} edits (threshold ${Math.round(EDIT_THRESHOLD * 1.5)}). Consider whether this could be split into smaller surgical edits.`;
      }
    } else if (toolName === 'Write') {
      note = checkWrite(toolInput.file_path, toolInput.content);
    }
  } catch {
    // Ignore parse errors.
  }

  // A nudge about diff size only changes anything if the model reads it;
  // hook stderr is discarded on exit 0, so this was previously a no-op.
  return note ? { additionalContext: [note] } : rawInput;
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'PostToolUse');
}

module.exports = { run };
