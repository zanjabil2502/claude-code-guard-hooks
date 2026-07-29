#!/usr/bin/env node
/**
 * golangci-lint Hook (Ponytail/big-tech-lint gap-fill)
 *
 * go-vet.js only runs `go vet` (compiler-level correctness checks).
 * golangci-lint aggregates a much stricter rule set (staticcheck, unused,
 * errcheck, and more) - the linter tier most big-tech Go teams standardize
 * on. Runs alongside go-vet.js rather than replacing it: go vet needs no
 * extra install and is one of golangci-lint's own default linters, so the
 * overlap is cheap and go-vet still fires when golangci-lint isn't installed.
 *
 * Best-effort: silently no-ops when the golangci-lint binary is unavailable
 * or the file isn't inside a Go module.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');


function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 30000 });
}

function binExists(command) {
  const result = exec(command, ['--version']);
  return !result.error;
}

function findModuleRoot(startDir) {
  let dir = startDir;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'go.mod'))) return dir;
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
  if (!filePath || path.extname(filePath).toLowerCase() !== '.go' || !fs.existsSync(filePath)) {
    return;
  }
  if (!binExists('golangci-lint')) return;

  filePath = path.resolve(filePath);
  const pkgDir = path.dirname(filePath);
  if (!findModuleRoot(pkgDir)) return;

  const result = exec('golangci-lint', ['run', '--fast-only', '.'], pkgDir);
  const output = (result.stdout || '').trim();
  if (output) {
    note(`[golangci-lint] issues found in ${pkgDir}:\n${output}`);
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
