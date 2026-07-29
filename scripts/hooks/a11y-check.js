#!/usr/bin/env node
/**
 * Accessibility Heuristic Hook (gap-fill)
 *
 * design-quality-check.js flags generic-looking UI but never checks
 * accessibility. This hook runs a handful of cheap, regex-based WCAG
 * heuristics on edited JSX/TSX/HTML - not a real linter (no AST parsing),
 * so it undercounts and can be wrong on edge cases, but catches the most
 * common misses at zero dependency cost.
 *
 * Best-effort and intentionally narrow: 4 checks, not a full a11y audit.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const MARKUP_EXT = new Set(['.jsx', '.tsx', '.html']);

// Findings are collected, not printed. A hook's stderr is discarded on
// exit 0, so anything written there never reaches the model - run()
// returns these as hookSpecificOutput.additionalContext instead, which is
// the only channel that injects text into the model's context.
const findings = [];

function note(msg) {
  findings.push(String(msg));
}

function checkFile(filePath) {
  if (!filePath || !MARKUP_EXT.has(path.extname(filePath).toLowerCase()) || !fs.existsSync(filePath)) {
    return;
  }

  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return;
  }

  const issues = [];

  // <img ...> without alt=
  const imgTags = content.match(/<img\b[^>]*>/gi) || [];
  const imgsMissingAlt = imgTags.filter(tag => !/\balt\s*=/.test(tag));
  if (imgsMissingAlt.length > 0) {
    issues.push(`${imgsMissingAlt.length} <img> tag(s) without alt=`);
  }

  // onClick on a div/span without a role attribute (not natively focusable/interactive)
  const clickableDivSpan = content.match(/<(div|span)\b[^>]*\bonClick\s*=[^>]*>/gi) || [];
  const missingRole = clickableDivSpan.filter(tag => !/\brole\s*=/.test(tag));
  if (missingRole.length > 0) {
    issues.push(`${missingRole.length} <div>/<span onClick> without a role attribute (prefer a <button>)`);
  }

  // <input ...> without an associated label, aria-label, or aria-labelledby
  const inputTags = content.match(/<input\b[^>]*>/gi) || [];
  const unlabeledInputs = inputTags.filter(
    tag => !/\baria-label(ledby)?\s*=/.test(tag) && !/\btype\s*=\s*["'](hidden|submit|button)["']/i.test(tag)
  );
  if (unlabeledInputs.length > 0 && !/<label\b/i.test(content)) {
    issues.push(`${unlabeledInputs.length} <input> tag(s) with no <label> anywhere in the file and no aria-label`);
  }

  // Empty or icon-only <button> without aria-label
  const buttonTags = content.match(/<button\b[^>]*>\s*(<[^>]*\/?>)*\s*<\/button>/gi) || [];
  const unlabeledButtons = buttonTags.filter(tag => !/\baria-label\s*=/.test(tag) && !/[a-zA-Z]{2,}/.test(tag.replace(/<[^>]*>/g, '')));
  if (unlabeledButtons.length > 0) {
    issues.push(`${unlabeledButtons.length} icon-only/empty <button> without aria-label`);
  }

  if (issues.length > 0) {
    note(`[A11y] Possible accessibility gaps in ${filePath}:\n- ${issues.join('\n- ')}`);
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

// Required lazily: run-with-flags.js require()s this module and resolves
// run()'s return value itself, so the standalone path's helper is only
// needed when this file is executed directly.
if (require.main === module) {
  require('../lib/hook-io').runAsStdinHook(run, 'PostToolUse');
}

module.exports = { run };
