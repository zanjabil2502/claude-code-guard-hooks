#!/usr/bin/env node
/**
 * Stop Hook: Recap Nudge
 *
 * Suggests invoking the `recap` skill when at least one Edit/Write/
 * MultiEdit happened this response - a plain-language, bullet-point
 * summary of what was actually done.
 *
 * Non-blocking, but still heard: the nudge goes out as
 * hookSpecificOutput.additionalContext, which Claude Code documents for
 * Stop as "non-error feedback delivered to the model; the conversation
 * continues so the model can act on it". No decision:"block" needed - that
 * would frame a suggestion as an error. The previous stderr write reached
 * nobody: a hook's stderr is discarded on exit 0, so this hook was asking
 * for a skill invocation the model never saw the request for.
 */

'use strict';

const fs = require('fs');
const { getMarkerFile } = require('./post-edit-recap-marker');


function run(rawInput) {
  const markerFile = getMarkerFile();
  const changed = fs.existsSync(markerFile);
  try {
    fs.unlinkSync(markerFile);
  } catch {
    // best-effort
  }

  if (!changed) return rawInput;

  // The marker is unlinked above, so the next Stop firing sees no changes
  // and stays silent - that's what keeps a continuing conversation from
  // re-nudging forever.
  return {
    additionalContext: [
      '[Recap] Files changed this response - invoke claude-code-guard-hooks:recap and close with a plain-language, bullet-point summary of what was actually done.'
    ]
  };
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'Stop');
}

module.exports = { run };
