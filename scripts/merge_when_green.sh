#!/usr/bin/env bash
#
# Merge a pull request only when every CI job has actually passed.
#
#   bash scripts/merge_when_green.sh <pr-number>
#
# Why this exists: `gh pr checks --watch` can fail with a transient API error, and a
# chained `gh pr merge` then merges whatever state the PR happens to be in. That is how
# PR #95 briefly merged while its Docker job was still running. This script fails closed:
# it merges only after the watch succeeds AND every check conclusion is SUCCESS.
#
# The branch is intentionally kept after merging (decision D-010).

set -euo pipefail

PR="${1:?usage: merge_when_green.sh <pr-number>}"

echo "== waiting for checks on PR #${PR} =="
if ! gh pr checks "${PR}" --watch --fail-fast; then
  echo "FAILED: at least one check did not pass. Refusing to merge #${PR}." >&2
  exit 1
fi

echo "== confirming every conclusion is SUCCESS =="
conclusions="$(gh pr view "${PR}" --json statusCheckRollup \
  --jq '[.statusCheckRollup[].conclusion] | unique | join(",")')"
echo "   conclusions: ${conclusions:-<none>}"

if [ "${conclusions}" != "SUCCESS" ]; then
  echo "FAILED: not every check concluded SUCCESS (got '${conclusions}'). Refusing to merge." >&2
  exit 1
fi

echo "== merging =="
gh pr merge "${PR}" --squash
echo "MERGED_OK #${PR}"
