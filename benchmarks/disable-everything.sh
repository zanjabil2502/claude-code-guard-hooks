#!/usr/bin/env bash
# Disables ALL plugins, hooks, and local skills to approximate a stock
# Claude Code install, for capturing a true "default Claude Code" baseline
# to manually compare the scenarios in scenarios.json against.
#
# This modifies your REAL ~/.claude/settings.json and moves your REAL
# ~/.claude/skills directory aside. It affects every Claude Code session
# on this machine until you run restore-everything.sh, not just a
# sandboxed benchmark run - there is no way to isolate this to "just this
# plugin's testing" because plugins/hooks/skills are loaded globally at
# session start, not per-project.
#
# After running this, start a NEW Claude Code session - hooks and plugins
# load at session start, so this session keeps running with what was
# already loaded before you ran this script.
set -euo pipefail

CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SETTINGS="$CLAUDE_DIR/settings.json"
SETTINGS_BACKUP="$CLAUDE_DIR/settings.json.pre-benchmark-backup"
SKILLS_DIR="$CLAUDE_DIR/skills"
SKILLS_BACKUP="$CLAUDE_DIR/skills.pre-benchmark-backup"

if [ -f "$SETTINGS_BACKUP" ]; then
  echo "Backup already exists at $SETTINGS_BACKUP - run restore-everything.sh before disabling again." >&2
  exit 1
fi

if [ ! -f "$SETTINGS" ]; then
  echo "No settings file found at $SETTINGS - nothing to disable." >&2
  exit 1
fi

cp "$SETTINGS" "$SETTINGS_BACKUP"
echo "Backed up settings to $SETTINGS_BACKUP"

python3 -c "
import json
path = '$SETTINGS'
with open(path) as f:
    s = json.load(f)
if 'enabledPlugins' in s:
    for name in list(s['enabledPlugins'].keys()):
        s['enabledPlugins'][name] = False
s['hooks'] = {}
with open(path, 'w') as f:
    json.dump(s, f, indent=2)
"
echo "Disabled every plugin and cleared all hooks in $SETTINGS"

if [ -d "$SKILLS_DIR" ] && [ ! -d "$SKILLS_BACKUP" ]; then
  mv "$SKILLS_DIR" "$SKILLS_BACKUP"
  echo "Moved local skills directory aside: $SKILLS_DIR -> $SKILLS_BACKUP"
fi

echo ""
echo "Done. Start a NEW Claude Code session now to see stock behavior."
echo "Restore everything with: bash benchmarks/restore-everything.sh"
