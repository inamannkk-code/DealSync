#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

MSG="${1:-chore: sync local CallSync CRM updates}"
git pull --rebase --autostash origin main
if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -m "$MSG"
  git push origin main
  echo "Changes pushed to GitHub (main)!"
else
  echo "Already up to date — nothing to commit."
fi
