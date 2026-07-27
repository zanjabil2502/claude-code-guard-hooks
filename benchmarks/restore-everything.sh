#!/usr/bin/env bash
# Restores whatever disable-everything.sh backed up: settings.json
# (plugins, hooks) and the local skills directory, if either was moved.
set -euo pipefail

CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SETTINGS="$CLAUDE_DIR/settings.json"
SETTINGS_BACKUP="$CLAUDE_DIR/settings.json.pre-benchmark-backup"
SKILLS_DIR="$CLAUDE_DIR/skills"
SKILLS_BACKUP="$CLAUDE_DIR/skills.pre-benchmark-backup"

if [ ! -f "$SETTINGS_BACKUP" ]; then
  echo "No backup found at $SETTINGS_BACKUP - nothing to restore." >&2
  exit 1
fi

mv "$SETTINGS_BACKUP" "$SETTINGS"
echo "Restored settings from backup"

if [ -d "$SKILLS_BACKUP" ]; then
  if [ -d "$SKILLS_DIR" ]; then
    echo "WARNING: $SKILLS_DIR already exists, not overwriting. Backup left at $SKILLS_BACKUP - merge manually." >&2
  else
    mv "$SKILLS_BACKUP" "$SKILLS_DIR"
    echo "Restored local skills directory"
  fi
fi

echo ""
echo "Done. Start a NEW Claude Code session to pick up the restored config."
