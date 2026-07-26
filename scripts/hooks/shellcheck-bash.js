#!/usr/bin/env node
/**
 * Shellcheck Hook (gap-fill)
 *
 * None of ecc's hooks lint bash/shell scripts at all, even though hooks,
 * install scripts, and CI glue in most repos are written in bash. This
 * hook runs `shellcheck` on edited .sh/.bash files.
 *
 * Best-effort: silently no-ops when the shellcheck binary is unavailable.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MAX_STDIN = 1024 * 1024;
const SHELL_EXTENSIONS = new Set(['.sh', '.bash']);

function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 15000 });
}

function binExists(command) {
  const result = exec(command, ['--version']);
  return !result.error;
}

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function checkFile(filePath) {
  if (!filePath || !SHELL_EXTENSIONS.has(path.extname(filePath).toLowerCase()) || !fs.existsSync(filePath)) {
    return;
  }
  if (!binExists('shellcheck')) return;

  filePath = path.resolve(filePath);
  const result = exec('shellcheck', [filePath], path.dirname(filePath));
  if (result.stdout && result.stdout.trim()) {
    log(`[Shellcheck] issues found in ${filePath}:\n${result.stdout.trim()}`);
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
