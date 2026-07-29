#!/usr/bin/env node
/**
 * Dependency Audit Hook (gap-fill)
 *
 * None of the other hooks in this plugin check for known-vulnerable
 * dependencies - security-review covers code-level issues, not the
 * supply chain. This hook runs the ecosystem-appropriate audit tool when
 * a dependency manifest is edited (package.json/-lock, requirements.txt,
 * Cargo.toml/.lock, go.mod/.sum).
 *
 * Best-effort: silently no-ops when the audit tool isn't installed. Does
 * not run on every edit - only when a manifest file itself changes, since
 * these commands hit a registry/database and can be slow.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');


const MANIFESTS = {
  'package.json': { bin: 'npm', args: ['audit', '--audit-level=high'] },
  'package-lock.json': { bin: 'npm', args: ['audit', '--audit-level=high'] },
  'requirements.txt': { bin: 'pip-audit', args: ['-r', 'requirements.txt'] },
  'Cargo.toml': { bin: 'cargo', args: ['audit'] },
  'Cargo.lock': { bin: 'cargo', args: ['audit'] },
  'go.mod': { bin: 'govulncheck', args: ['./...'] },
  'go.sum': { bin: 'govulncheck', args: ['./...'] }
};

function exec(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 60000 });
}

function binExists(command) {
  const result = exec(command, ['--version']);
  return !result.error;
}

// Findings are collected, not printed - see a11y-check.js. Hook stderr is
// discarded on exit 0; additionalContext is what reaches the model.
const findings = [];

function note(msg) {
  findings.push(String(msg));
}

function checkFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return;

  const basename = path.basename(filePath);
  const manifest = MANIFESTS[basename];
  if (!manifest) return;
  if (!binExists(manifest.bin)) return;

  const cwd = path.dirname(path.resolve(filePath));
  const result = exec(manifest.bin, manifest.args, cwd);
  const output = ((result.stdout || '') + (result.stderr || '')).trim();

  // Each tool's "clean" output differs; only warn when it actually mentions
  // vulnerabilities rather than trying to parse exit codes (npm audit exits
  // non-zero even for low-severity findings we don't want to nag about here).
  if (output && /vulnerabilit(y|ies)|advisor(y|ies)|CVE-/i.test(output)) {
    note(`[DependencyAudit] ${manifest.bin} found issues after editing ${basename}:\n${output}`);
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
