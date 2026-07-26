#!/usr/bin/env node
/**
 * Go Vet Hook (gap-fill)
 *
 * quality-gate.js only runs `gofmt` on .go files (formatting, no static
 * analysis). This hook closes that gap by running `go vet` scoped to the
 * edited file's package directory, giving Go the same format+typecheck
 * parity that JS/TS already gets from stop-format-typecheck.js.
 *
 * Best-effort: silently no-ops when the go binary is unavailable or the
 * file isn't inside a Go module.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MAX_STDIN = 1024 * 1024;

function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 20000 });
}

function binExists(command) {
  const result = exec(command, ['version']);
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

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function checkFile(filePath) {
  if (!filePath || path.extname(filePath).toLowerCase() !== '.go' || !fs.existsSync(filePath)) {
    return;
  }
  if (!binExists('go')) return;

  filePath = path.resolve(filePath);
  const pkgDir = path.dirname(filePath);
  if (!findModuleRoot(pkgDir)) return;

  const result = exec('go', ['vet', '.'], pkgDir);
  if (result.stderr && result.stderr.trim()) {
    log(`[GoVet] go vet found issues in ${pkgDir}:\n${result.stderr.trim()}`);
  }
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput);
    checkFile(String(input.tool_input?.file_path || ''));
  } catch {
    // Ignore parse errors.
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
  });
}

module.exports = { run };
