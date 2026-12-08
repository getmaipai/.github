#!/usr/bin/env bash
# @maipai/standards - shared check.sh core.
#
# Pinned by every getmaipai repo's scripts/check.sh (called after the repo's
# own build/lint/test steps). Runs the checks that are the same everywhere:
# gitleaks, the PII wordlist scan, the prose lint, engine ports, the licence check, the architect rulebook lint, and the docs gate.
# Every category runs even if an earlier one fails, so one commit shows
# every problem at once; the exit code is non-zero if any category failed.
#
# Usage: bash <path-to-this-file> <repo-root>
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STD_VERSION="$(cat "$(dirname "$HERE")/VERSION")"
REPO_ROOT="${1:-.}"
cd "$REPO_ROOT"

STATUS=0

echo "== standards: gitleaks (working tree)"
# Per-commit gate scans the working tree, not committed history: every prior
# commit already passed this same gate when it was made, so rescanning all of
# history on every commit is pure repeat work that grows with repo size. The
# release skill's preflight runs the full-history `gitleaks git` audit once
# per release instead.
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks dir --no-banner --redact .
  if [ $? -ne 0 ]; then
    echo "gitleaks found problems"
    STATUS=1
  fi
else
  echo "WARN: gitleaks not installed (brew install gitleaks)"
fi

echo "== standards: PII wordlist"
bash "$HERE/pii-scan.sh" "$REPO_ROOT" || STATUS=1

echo "== standards: prose lint"
bash "$HERE/prose-lint.sh" "$REPO_ROOT" || STATUS=1

echo "== standards: engine ports"
bash "$HERE/engine-port-check.sh" "$REPO_ROOT" || STATUS=1

echo "== standards: licence check"
bash "$HERE/licence-check.sh" "$REPO_ROOT" || STATUS=1

echo "== standards: architect rulebook"
bash "$HERE/architect-check.sh" "$REPO_ROOT" || STATUS=1

echo "== standards: docs gate"
if command -v bun >/dev/null 2>&1; then
  bun "$HERE/docs-gate.ts" "$REPO_ROOT" || STATUS=1
else
  echo "bun is not installed; the docs gate needs it (brew install oven-sh/bun/bun)"
  STATUS=1
fi

if [ "$STATUS" -eq 0 ]; then
  echo "== standards core passed (std-v$STD_VERSION)"
else
  echo "== standards core FAILED (std-v$STD_VERSION)"
fi

exit "$STATUS"
