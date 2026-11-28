# 18. GitHub workflow (issues, branches, PRs, CI, auto-merge)

Goal: work in small, safe, reversible steps. `main` is always the last known good state. If the agent fails or a session ends, anyone (a human or a fresh agent) can resume from the issues, PRs, tags and `main`.
The GitHub CLI `gh` is installed and authenticated on the machine. Use it for everything on GitHub.

## 1. Step 0 bootstrap (before any application code)
1. **Check tools:** `gh auth status`, `git --version`, `docker --version`. If `gh` is not authenticated, stop and tell the human. Get the login: `gh api user --jq .login`.
2. **Repo:** work in the repository root. If it is not a git repo, `git init -b main`. If no GitHub repo exists: `gh repo create asha-voice --public --source=. --remote=origin --description "Voice-first health records for India's ASHA workers. Speak a home visit, hear back only the uncertain fields, correct by voice. Confidence-gated read-back; Hindi, English and Hinglish. Built for Scaler x Wispr Flow India Runs on Voice."` (if the name is taken use `asha-voice-talq` and log it in `docs/DECISIONS.md`). Add topics: `gh repo edit --add-topic voice --add-topic speech-recognition --add-topic healthcare --add-topic india --add-topic hinglish --add-topic accessibility --add-topic fastapi --add-topic react --add-topic docker --add-topic hackathon`.
3. **Place files:** copy this context folder to `docs/context/`; copy `reference/github/ci.yml` to `.github/workflows/ci.yml`, `pull_request_template.md` to `.github/pull_request_template.md`, `ISSUE_TEMPLATE/*` to `.github/ISSUE_TEMPLATE/`; add `LICENSE` (MIT), `.gitignore`, `.env.example` (from `reference/`), and a stub `README.md`.
4. **Bootstrap commit:** the one commit allowed directly on `main`: `git add -A && git commit -m "chore: bootstrap context, CI, templates" && git push -u origin main`. Every later change goes through an issue, a branch and a PR.
5. **Create everything:** run `python3 docs/context/reference/github/bootstrap_github.py --context docs/context`. It creates labels, milestones (P0 to P7 plus Human tasks), one issue per task (`[T1.2] ...`), one gate issue per phase (`[GATE-P1] ...`), one issue per human task, and a `[TRACKER]` issue. All issues are assigned to `@me` (the repository owner). Run with `--dry-run` first to see the plan. It is idempotent.
6. **Verify:** `gh issue list --limit 200`, `gh label list`, and the first CI run on `main` is green (CI skips parts that do not exist yet).

## 2. Labels
`phase:p0..p7`, `area:backend|frontend|infra|eval|docs|fullstack`, `type:feature|test|bug|docs|infra|gate|human`, `priority:core|should|could`, `status:blocked`, `status:needs-human`, `human-task`, `agent-pr`, `auto-merged`.

## 3. The per-issue cycle
1. **Pick:** lowest-numbered open issue in the current phase that is assigned to `@me`, has no unmet dependency, and is not `human-task`, `status:blocked` or `status:needs-human`. The `[GATE-Pn]` issue comes last in its phase.
2. **Assign and branch:** `gh issue edit <n> --add-assignee @me`; `git switch main && git pull --ff-only && git switch -c issue-<n>-<short-slug>`. Comment on the issue: "Starting".
3. **Implement:** tests first when practical; run the tests locally; read the real output.
4. **Commit:** small commits, `<type>: <what> (#n)`. `git push -u origin HEAD`.
5. **PR:** `gh pr create --base main --title "[T1.2] ..." --body-file <filled template> --assignee @me --label agent-pr --label phase:pN` and include `Closes #n`. Fill every section of the PR template with real output.
6. **CI:** `gh pr checks <pr> --watch`. On failure: `gh run view --log-failed`, fix on the same branch, push, repeat. After 3 failed attempts: label `status:blocked`, comment the failure and what you tried, leave the PR open, and move to another independent issue.
7. **Self-audit** (the audit checklist in `16_REVIEW_PROTOCOL.md`) on the PR diff. Record the verdict in the PR.
8. **Merge (no human review needed) when ALL of these are true:**
   - CI is green on the PR head (all jobs, none pending or skipped by error);
   - the local tests were run and their real output is in the PR;
   - every acceptance item of the issue was verified;
   - self-audit verdict is READY;
   - the diff only touches the issue's scope plus `docs/TASKS.md`, the phase report and `docs/DECISIONS.md`;
   - no hard rule is broken (no keys, no network at startup, no secrets, contract unchanged or updated with tests);
   - `main` CI is green.
   Then: `gh pr merge <pr> --squash --delete-branch`, add label `auto-merged`, `git switch main && git pull --ff-only`, confirm the issue closed.
   If any condition is false: label `status:needs-human`, comment why, do not merge, continue with other issues.
9. **Gate:** when all task issues of a phase are closed, work `[GATE-Pn]`: run the phase acceptance checks, write `docs/PHASE_n_REPORT.md`, PR and merge as above, then `git tag phase-n-done && git push origin phase-n-done`, and close the gate issue with a comment summarising the evidence.
10. **Next issue.** Parallel work: frontend (P3) may start after P0 using mocks; use separate branches and keep each PR small to avoid conflicts.

## 4. CI (`.github/workflows/ci.yml`)
Jobs: secrets scan; backend (ruff and pytest); frontend (lint if present, test if present, build); docker (`docker compose build`, `up -d`, health check through nginx, home page check, `down -v`) with no env vars and no keys. Parts that do not exist yet are skipped so the very first runs pass. Frontend scripts must be non-interactive: `"test": "vitest run"`, a `lint` script, and a `build` script. **Never weaken or disable CI to make a PR pass.** Changing CI needs its own issue and a clear explanation.

## 5. Safety limits for the agent
Never: use `--admin` or bypass checks; force-push; rewrite `main` history; merge a PR with failing or pending checks; close `human-task` issues; change repo visibility, secrets, collaborators or branch protection; delete the repo or other branches than the merged feature branch; commit secrets; merge changes that break the contract without tests. Do not enable required human reviews. If `main` goes red, fixing it is the next task (fix forward through a small PR, or `git revert` through a PR).

## 6. Continuation protocol (agent failed, restarted or replaced)
A fresh session reads `docs/context/00_MASTER_PROMPT.md`, then runs `gh issue list --assignee @me --state open`, `gh pr list --state open`, `git log --oneline -20` and `git tag`. Resume the oldest open `agent-pr` PR (check its CI) or the next issue. `main` plus the latest `phase-n-done` tag is the safe baseline; to roll back, create a branch from the tag and open a PR, never rewrite history.

## 7. Command cheat sheet
```
gh issue list --assignee @me --state open --limit 200
gh issue view <n>
gh issue edit <n> --add-assignee @me --add-label status:blocked
gh issue comment <n> --body "..."
gh pr create --base main --title "..." --body-file pr.md --assignee @me --label agent-pr
gh pr checks <pr> --watch
gh run view --log-failed
gh pr merge <pr> --squash --delete-branch
git tag phase-1-done && git push origin phase-1-done
```
