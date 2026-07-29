/**
 * Shared hook I/O: figuring out which event a hook is running under, and
 * turning a run() return value into the bytes a hook is supposed to emit.
 *
 * Both matter because a hook has exactly one channel to the model. stderr
 * is discarded on exit 0, and a bare top-level `additionalContext` is
 * rejected ("Did you mean hookSpecificOutput.additionalContext (with a
 * hookEventName)?"). Only hookSpecificOutput.additionalContext, stamped
 * with the event the hook actually ran under, is injected into context.
 *
 * run-with-flags.js handles this for hooks it require()s, but hooks are
 * also invoked directly (`node scripts/hooks/a11y-check.js`) by the
 * benchmark suite and by hand - so the standalone entry points need the
 * same resolution, or they print "[object Object]".
 */

'use strict';

const { buildAdditionalContext } = require('../hooks/pretooluse-visible-output');

const MAX_STDIN = 1024 * 1024;

// Fallback mapping from hook id to hook event, used only when the stdin
// payload doesn't carry hook_event_name (a hand-run test, malformed JSON).
// Longest prefix first, so `pre:compact` isn't swallowed by `pre:`.
const HOOK_EVENT_PREFIXES = [
  ['pre:compact', 'PreCompact'],
  ['session:start', 'SessionStart'],
  ['session:end', 'SessionEnd'],
  ['user-prompt:', 'UserPromptSubmit'],
  ['stop:', 'Stop'],
  ['post:', 'PostToolUse'],
  ['pre:', 'PreToolUse'],
];

/**
 * The event a hook is running under, preferring the hook input's own
 * `hook_event_name` - every Claude Code hook payload carries it. The hook
 * id can't always stand in: `post:mcp-health-check` is registered under
 * both PostToolUse and PostToolUseFailure, and an additionalContext
 * payload whose hookEventName doesn't match its event is rejected.
 *
 * @param {string} raw - Raw stdin JSON
 * @param {string} [hookIdOrEvent] - Hook id (`post:a11y-check`) or a plain
 *   event name to fall back to when the payload doesn't say.
 * @returns {string}
 */
function resolveHookEventName(raw, hookIdOrEvent) {
  try {
    const payload = JSON.parse(raw);
    const name = payload && typeof payload === 'object' ? payload.hook_event_name : '';
    if (typeof name === 'string' && name) return name;
  } catch {
    // fall through to the id-prefix guess
  }

  const id = String(hookIdOrEvent || '');
  for (const [prefix, event] of HOOK_EVENT_PREFIXES) {
    if (id.startsWith(prefix)) return event;
  }
  // Not a hook id - treat it as an event name given directly by the caller.
  return id || 'PreToolUse';
}

/**
 * Read stdin, hand it to run(), and emit the result the way the harness
 * expects. Mirrors resolveHookResult() in run-with-flags.js so a hook
 * behaves identically whether it's require()d or spawned.
 *
 * @param {(raw: string) => string | {additionalContext?: string|string[], stderr?: string, stdout?: string, exitCode?: number}} run
 * @param {string} [defaultEvent] - Event to assume when stdin carries no
 *   hook_event_name. Pass the event the hook is registered under.
 */
function runAsStdinHook(run, defaultEvent) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (raw.length < MAX_STDIN) raw += chunk.substring(0, MAX_STDIN - raw.length);
  });
  process.stdin.on('end', () => {
    let output;
    try {
      output = run(raw);
    } catch (err) {
      // Fail open: a crashing advisory hook must not block the tool call.
      process.stderr.write(`[Hook] run() error: ${err.message}\n`);
      process.stdout.write(raw);
      process.exit(0);
      return;
    }

    if (typeof output === 'string' || Buffer.isBuffer(output)) {
      process.stdout.write(String(output));
      process.exit(0);
      return;
    }

    if (output && typeof output === 'object') {
      if (output.stderr) process.stderr.write(String(output.stderr).replace(/\n?$/, '\n'));

      if (Object.prototype.hasOwnProperty.call(output, 'additionalContext')) {
        const event =
          typeof output.hookEventName === 'string' && output.hookEventName
            ? output.hookEventName
            : resolveHookEventName(raw, defaultEvent);
        process.stdout.write(buildAdditionalContext(output.additionalContext, event));
      } else if (Object.prototype.hasOwnProperty.call(output, 'stdout')) {
        process.stdout.write(String(output.stdout ?? ''));
      } else {
        process.stdout.write(raw);
      }

      process.exit(Number.isInteger(output.exitCode) ? output.exitCode : 0);
      return;
    }

    process.stdout.write(raw);
    process.exit(0);
  });
}

module.exports = { resolveHookEventName, runAsStdinHook, MAX_STDIN };
