#!/usr/bin/env node
'use strict';

function normalizeAdditionalContext(value) {
  if (Array.isArray(value)) {
    return value
      .map(item => String(item || '').trim())
      .filter(Boolean)
      .join('\n');
  }

  return String(value || '').trim();
}

function combineAdditionalContext(current, next) {
  const currentText = normalizeAdditionalContext(current);
  const nextText = normalizeAdditionalContext(next);

  if (!currentText) return nextText;
  if (!nextText) return currentText;

  return `${currentText}\n${nextText}`;
}

// Events whose hookSpecificOutput accepts additionalContext. Anything else
// (SessionEnd, PreCompact, ...) has no channel for injecting text into the
// model's context, so a hook running under those events gets an empty
// stdout instead of a payload the harness would reject.
//
// Stop/SubagentStop are on this list deliberately: per Claude Code's own
// schema, "additionalContext is non-error feedback delivered to the model;
// the conversation continues so the model can act on it" - i.e. a Stop hook
// does NOT need decision:"block" to be heard. Blocking frames the same text
// as an error and reads to the user as if the assistant halted; plain
// additionalContext keeps the turn flowing and just hands the model
// something to act on.
const ADDITIONAL_CONTEXT_EVENTS = new Set([
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PostToolBatch',
  'Stop',
  'SubagentStop',
  'UserPromptSubmit',
  'SessionStart',
]);

/**
 * Wrap text as the hookSpecificOutput payload for a given hook event. A
 * bare top-level `additionalContext` is rejected by the harness ("Did you
 * mean hookSpecificOutput.additionalContext (with a hookEventName)?"), and
 * hookEventName has to match the event the hook actually ran under - so
 * callers pass the value from the hook input's own `hook_event_name`.
 *
 * @param {string|string[]} value
 * @param {string} [hookEventName]
 * @returns {string} JSON payload, or '' when there is nothing to say or the
 *   event has no additionalContext channel.
 */
function buildAdditionalContext(value, hookEventName = 'PreToolUse') {
  const additionalContext = normalizeAdditionalContext(value);
  if (!additionalContext) return '';
  if (!ADDITIONAL_CONTEXT_EVENTS.has(hookEventName)) return '';

  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName,
      additionalContext,
    },
  });
}

function buildPreToolUseAdditionalContext(value) {
  return buildAdditionalContext(value, 'PreToolUse');
}

module.exports = {
  ADDITIONAL_CONTEXT_EVENTS,
  buildAdditionalContext,
  buildPreToolUseAdditionalContext,
  combineAdditionalContext,
  normalizeAdditionalContext,
};
