#!/usr/bin/env node
/**
 * Cargo Clippy Hook (Ponytail/big-tech-lint gap-fill)
 *
 * No hook in this set covers Rust at all. clippy is the standard strict
 * linter for Rust (equivalent role to golangci-lint for Go, ESLint for
 * JS/TS, ruff for Python). Runs on the whole crate (clippy has no reliable
 * single-file mode), scoped to the crate the edited file belongs to.
 *
 * Best-effort: silently no-ops when cargo is unavailable, the file isn't
 * inside a Cargo project, or clippy times out (can be slow on large crates -
 * disable via CCGH_DISABLED_HOOKS=post:rust-clippy if it's too slow).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');


function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 45000 });
}

function binExists(command) {
  const result = exec(command, ['--version']);
  return !result.error;
}

function findCrateRoot(startDir) {
  let dir = startDir;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'Cargo.toml'))) return dir;
    dir = path.dirname(dir);
  }
  return null;
}

// Findings are collected, not printed - see a11y-check.js. Hook stderr is
// discarded on exit 0; additionalContext is what reaches the model.
const findings = [];

function note(msg) {
  findings.push(String(msg));
}

function checkFile(filePath) {
  if (!filePath || path.extname(filePath).toLowerCase() !== '.rs' || !fs.existsSync(filePath)) {
    return;
  }
  if (!binExists('cargo')) return;

  filePath = path.resolve(filePath);
  const crateRoot = findCrateRoot(path.dirname(filePath));
  if (!crateRoot) return;

  const result = exec('cargo', ['clippy', '--quiet', '--message-format=short'], crateRoot);
  const output = ((result.stdout || '') + (result.stderr || '')).trim();
  if (output && /warning|error/i.test(output)) {
    note(`[Clippy] issues found in crate ${crateRoot}:\n${output}`);
  }
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    checkFile(String(input.tool_input?.file_path || ''));
  } catch {
    // Ignore parse errors.
  }
  return findings.length > 0 ? { additionalContext: findings } : rawInput;
}

if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'PostToolUse');
}

module.exports = { run };
