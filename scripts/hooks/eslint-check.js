#!/usr/bin/env node
/**
 * ESLint Hook (Ponytail/big-tech-lint gap-fill)
 *
 * ECC's quality-gate and stop-format-typecheck only format (Biome/Prettier)
 * and typecheck (tsc) JS/TS - neither catches lint-level issues (unused
 * vars, floating promises, etc.) that formatters don't touch. This hook
 * runs ESLint on edited JS/TS files.
 *
 * Best-effort: no-ops when there's no ESLint config or no eslint binary
 * (checks local node_modules/.bin first, then a global install).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MAX_STDIN = 1024 * 1024;
const JS_TS_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
const ESLINT_CONFIGS = [
  'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts',
  '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml', '.eslintrc.yaml'
];

function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 20000 });
}

function findProjectRoot(startDir) {
  let dir = startDir;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    dir = path.dirname(dir);
  }
  return startDir;
}

function hasEslintConfig(projectRoot) {
  if (ESLINT_CONFIGS.some(f => fs.existsSync(path.join(projectRoot, f)))) return true;
  const pkgPath = path.join(projectRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      return Boolean(pkg.eslintConfig);
    } catch {
      return false;
    }
  }
  return false;
}

function resolveEslintBin(projectRoot) {
  const localBin = path.join(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'eslint.cmd' : 'eslint');
  if (fs.existsSync(localBin)) return localBin;
  const probe = exec('eslint', ['--version']);
  return probe.error ? null : 'eslint';
}

function log(msg) {
  process.stderr.write(`${msg}\n`);
}

function checkFile(filePath) {
  if (!filePath || !JS_TS_EXT.has(path.extname(filePath).toLowerCase()) || !fs.existsSync(filePath)) {
    return;
  }

  filePath = path.resolve(filePath);
  const projectRoot = findProjectRoot(path.dirname(filePath));
  if (!hasEslintConfig(projectRoot)) return;

  const bin = resolveEslintBin(projectRoot);
  if (!bin) return;

  const result = exec(bin, ['--no-color', '--format', 'compact', filePath], projectRoot);
  const output = (result.stdout || '').trim();
  if (output && !/^0 problems/.test(output)) {
    log(`[ESLint] issues found in ${filePath}:\n${output}`);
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
