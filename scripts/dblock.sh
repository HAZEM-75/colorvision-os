#!/usr/bin/env bash
# Serialises use of the single local database between parallel agents.
# Usage: bash scripts/dblock.sh <command...>   e.g. bash scripts/dblock.sh npx supabase db reset
LOCK=".dblock"
for i in $(seq 1 600); do
  if mkdir "$LOCK" 2>/dev/null; then
    trap 'rmdir "$LOCK" 2>/dev/null' EXIT
    "$@"; exit $?
  fi
  # stale lock (holder died): older than 15 minutes
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +15 2>/dev/null)" ]; then rmdir "$LOCK" 2>/dev/null; fi
  sleep 3
done
echo "dblock: gave up waiting" >&2; exit 1
