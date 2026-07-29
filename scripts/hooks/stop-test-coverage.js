#!/usr/bin/env node
/**
 * Stop Hook: Test coverage nudge (Ponytail/Karpathy gap-fill)
 *
 * "Lazy code without its check is unfinished" (Ponytail) / Goal-Driven
 * Execution (Karpathy). gateguard-fact-force already asks the agent to
 * self-report a check when touching non-trivial logic (item 6), but that's
 * a promise made before the edit. This is the session-level, coarse
 * complement: if source files changed this response and NOT ONE test-looking
 * file was touched, warn once. Deliberately coarse (session-wide, not
 * per-file) to avoid false positives across languages with different test
 * conventions (co-located _test.go vs separate tests/ dirs vs inline
 * `#[cfg(test)]` modules).
 */

'use strict';

const fs = require('fs');
const { getAccumFile } = require('./post-edit-source-tracker');

const TEST_PATTERN = /(^|[/\\])(test_|_test\.|\.test\.|\.spec\.)|[/\\](tests?|__tests__|spec)[/\\]/i;

function run(rawInput) {
  const accumFile = getAccumFile();
  let raw = '';
  try {
    raw = fs.readFileSync(accumFile, 'utf8');
  } catch {
    return rawInput;
  } finally {
    try {
      fs.unlinkSync(accumFile);
    } catch {
      // best-effort
    }
  }

  const paths = [...new Set(raw.split('\n').map(p => p.trim()).filter(Boolean))];
  if (paths.length === 0) return rawInput;

  const testFiles = paths.filter(p => TEST_PATTERN.test(p));
  const sourceFiles = paths.filter(p => !TEST_PATTERN.test(p));

  if (sourceFiles.length === 0 || testFiles.length > 0) return rawInput;

  const preview = sourceFiles.slice(0, 5).join(', ') + (sourceFiles.length > 5 ? `, +${sourceFiles.length - 5} more` : '');

  // additionalContext, not stderr: this hook's whole ask is "invoke
  // verifying and actually run the check", and a hook's stderr is
  // discarded on exit 0 - the model never received the ask. On Stop,
  // additionalContext is delivered as non-error feedback and the
  // conversation continues so the model can act on it. The accumulator
  // file is consumed (unlinked) above, so a continuing conversation with
  // no further edits won't be nudged again.
  return {
    additionalContext: [
      `[TestCoverage] ${sourceFiles.length} source file(s) changed this response, no test file touched: ${preview}`,
      '[TestCoverage] If any of this covered a branch, loop, parser, or a money/security path, consider adding or updating a test.',
      "[TestCoverage] Before claiming this response is done, invoke claude-code-guard-hooks:verifying and actually run the check - don't assert it passes from memory."
    ]
  };
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'Stop');
}

module.exports = { run };
