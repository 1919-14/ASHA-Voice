#!/usr/bin/env bash
#
# Merge a pull request only when every CI job has actually passed.
#
#   bash scripts/merge_when_green.sh <pr-number>
#
# Why this exists: `gh pr checks --watch` can fail with a transient API error, and a
# chained `gh pr merge` then merges whatever state the PR happens to be in. That is how
# PR #95 briefly merged while its Docker job was still running.
#
# It also stops waiting on job *status*: GitHub sometimes leaves a job's status at
# IN_PROGRESS after its conclusion is already SUCCESS, which makes `--watch` hang
# forever (PR #110). A conclusion is what decides whether the work passed, so a
# conclusion is what this script waits for.
#
# The branch is intentionally kept after merging (decision D-010).

set -euo pipefail

PR="${1:?usage: merge_when_green.sh <pr-number>}"
MAX_ATTEMPTS="${MAX_ATTEMPTS:-60}"

rollup() {
  gh pr view "${PR}" --json statusCheckRollup --jq "$1"
}

echo "== waiting for every check on PR #${PR} to conclude =="
for attempt in $(seq 1 "${MAX_ATTEMPTS}"); do
  total="$(rollup '.statusCheckRollup | length')"

  if [ "${total}" -gt 0 ]; then
    failed="$(rollup '[.statusCheckRollup[] | select(.conclusion == "FAILURE" or .conclusion == "CANCELLED" or .conclusion == "TIMED_OUT" or .conclusion == "ACTION_REQUIRED")] | length')"
    if [ "${failed}" -gt 0 ]; then
      echo "FAILED: ${failed} check(s) did not pass. Refusing to merge #${PR}." >&2
      exit 1
    fi

    pending="$(rollup '[.statusCheckRollup[] | select(.conclusion == null)] | length')"
    if [ "${pending}" -eq 0 ]; then
      break
    fi
  fi

  if [ "${attempt}" -eq "${MAX_ATTEMPTS}" ]; then
    echo "FAILED: checks did not conclude in time. Refusing to merge #${PR}." >&2
    exit 1
  fi

  sleep 10
done

echo "== confirming every conclusion is SUCCESS =="
conclusions="$(rollup '[.statusCheckRollup[].conclusion] | unique | join(",")')"
echo "   conclusions: ${conclusions:-<none>}"

if [ "${conclusions}" != "SUCCESS" ]; then
  echo "FAILED: not every check concluded SUCCESS (got '${conclusions}'). Refusing to merge." >&2
  exit 1
fi

echo "== merging =="
gh pr merge "${PR}" --squash
echo "MERGED_OK #${PR}"
