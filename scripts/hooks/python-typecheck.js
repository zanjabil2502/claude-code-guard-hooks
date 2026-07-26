#!/usr/bin/env node
/**
 * Python Typecheck Hook (gap-fill)
 *
 * quality-gate.js only runs `ruff format` on .py files (formatting, no
 * static analysis). This hook closes that gap by running `ruff check`
 * (lint) and, if the project has mypy configured, `mypy` too - giving
 * Python the same format+typecheck parity that JS/TS already gets from
 * stop-format-typecheck.js.
 *
 * Best-effort: silently no-ops when ruff/mypy binaries are unavailable.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MAX_STDIN = 1024 * 1024;

function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 15000 });
}

function binExists(command) {
  const result = exec(command, ['--version']);
  return !result.error;
}

function hasMypyConfig(projectRoot) {
  const candidates = ['mypy.ini', '.mypy.ini', 'setup.cfg'];
  if (candidates.some(f => fs.existsSync(path.join(projectRoot, f)))) return true;

  const pyproject = path.join(projectRoot, 'pyproject.toml');
  if (fs.existsSync(pyproject)) {
    try {
      return fs.readFileSync(pyproject, 'utf8').includes('[tool.mypy]');
    } catch {
      return false;
    }
  }
  return false;
}

function findProjectRoot(startDir) {
  let dir = startDir;
  while (dir !== path.dirname(dir)) {
    if (['pyproject.toml', 'setup.py', 'setup.cfg', '.git'].some(f => fs.existsSync(path.join(dir, f)))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return startDir;
}

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function checkFile(filePath) {
  if (!filePath || path.extname(filePath).toLowerCase() !== '.py' || !fs.existsSync(filePath)) {
    return;
  }

  filePath = path.resolve(filePath);
  const projectRoot = findProjectRoot(path.dirname(filePath));

  if (binExists('ruff')) {
    const result = exec('ruff', ['check', filePath], projectRoot);
    if (result.stdout && result.stdout.trim()) {
      log(`[PythonTypecheck] ruff check found issues in ${filePath}:\n${result.stdout.trim()}`);
    }
  }

  if (hasMypyConfig(projectRoot) && binExists('mypy')) {
    const result = exec('mypy', [filePath], projectRoot);
    if (result.stdout && result.stdout.trim() && !/Success: no issues found/.test(result.stdout)) {
      log(`[PythonTypecheck] mypy found issues in ${filePath}:\n${result.stdout.trim()}`);
    }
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
