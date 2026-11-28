#!/usr/bin/env python3
"""Bootstrap GitHub labels, milestones and issues for ASHA-Voice from the context folder.

Idempotent: safe to re-run (existing labels are updated, existing issues are skipped by title).
Requires the GitHub CLI (gh), authenticated, and must be run from the repository root
(the repo must already exist and have a remote on GitHub).

Usage:
  python3 docs/context/reference/github/bootstrap_github.py --context docs/context
  python3 docs/context/reference/github/bootstrap_github.py --context docs/context --dry-run
"""
import argparse, json, re, subprocess, sys
from pathlib import Path

LABELS = [
    ("phase:p0", "1D76DB", "Phase 0: scaffold"), ("phase:p1", "1D76DB", "Phase 1: language core"),
    ("phase:p2", "1D76DB", "Phase 2: engine and API"), ("phase:p3", "1D76DB", "Phase 3: frontend"),
    ("phase:p4", "1D76DB", "Phase 4: storage and offline"), ("phase:p5", "1D76DB", "Phase 5: evaluation"),
    ("phase:p6", "1D76DB", "Phase 6: hardening"), ("phase:p7", "1D76DB", "Phase 7: deliverables"),
    ("area:backend", "0E8A16", "Backend"), ("area:frontend", "0E8A16", "Frontend"), ("area:infra", "0E8A16", "Docker, CI, scripts"),
    ("area:eval", "0E8A16", "Evaluation harness"), ("area:docs", "0E8A16", "Documentation"), ("area:fullstack", "0E8A16", "Backend and frontend"),
    ("type:feature", "A2EEEF", "New functionality"), ("type:test", "A2EEEF", "Tests"), ("type:bug", "D73A4A", "Bug"),
    ("type:docs", "A2EEEF", "Docs"), ("type:infra", "A2EEEF", "Infra"), ("type:gate", "5319E7", "Phase gate"), ("type:human", "FBCA04", "Human task"),
    ("priority:core", "B60205", "Tiny core: never cut"), ("priority:should", "FBCA04", "Should have"), ("priority:could", "C2E0C6", "Could have"),
    ("status:blocked", "000000", "Blocked"), ("status:needs-human", "FBCA04", "Needs a human decision or action"),
    ("human-task", "FBCA04", "Only a human can do this"), ("agent-pr", "BFD4F2", "Pull request created by the coding agent"),
    ("auto-merged", "0E8A16", "Merged automatically after checks and self-audit"),
]
MILESTONES = {0: "P0 Scaffold", 1: "P1 Language core", 2: "P2 Engine and API", 3: "P3 Frontend", 4: "P4 Storage and offline",
              5: "P5 Evaluation", 6: "P6 Hardening", 7: "P7 Deliverables"}
HUMAN_MS = "Human tasks"
AREA = {0: "area:infra", 1: "area:backend", 2: "area:backend", 3: "area:frontend", 4: "area:fullstack", 5: "area:eval", 6: "area:infra", 7: "area:docs"}
PRIORITY = {0: "priority:core", 1: "priority:core", 2: "priority:core", 3: "priority:core", 4: "priority:core", 5: "priority:should", 6: "priority:core", 7: "priority:should"}
DEPENDS = {0: [], 1: [0], 2: [1], 3: [0], 4: [2, 3], 5: [2], 6: [4, 5], 7: [6]}

def gh(*args, check=True, stdin=None):
    r = subprocess.run(["gh", *args], capture_output=True, text=True, input=stdin)
    if check and r.returncode != 0:
        raise SystemExit(f"gh {' '.join(args)} failed: {r.stderr.strip()}")
    return r.stdout

def parse(context: Path):
    tasks, gates, human = [], {}, []
    for n in range(8):
        f = context / "phases" / f"PHASE_{n}.md"
        if not f.exists(): continue
        for line in f.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^- \[ \] (T\d+\.\d+[a-z]?)\s+(.*)$", line)
            if m: tasks.append((n, m.group(1), m.group(2).strip()))
            a = re.match(r"^- \[ \] (A\d+\.\d+)\s+(.*)$", line)
            if a: gates.setdefault(n, []).append((a.group(1), a.group(2).strip()))
    hf = context / "15_HUMAN_TASKS.md"
    if hf.exists():
        for line in hf.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^- \[ \] (.*)$", line)
            if m: human.append(m.group(1).strip())
    return tasks, gates, human

def short(text, n=70):
    t = re.sub(r"`", "", text)
    t = t.split(". ")[0]
    return (t[:n].rstrip() + "...") if len(t) > n else t

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--context", default="docs/context")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    tasks, gates, human = parse(Path(args.context))
    planned = []
    for n, tid, text in tasks:
        planned.append(dict(title=f"[{tid}] {short(text)}", n=n, labels=[f"phase:p{n}", AREA[n], PRIORITY[n], "type:feature"], ms=MILESTONES[n],
            body=(f"**Phase:** P{n}  |  **Task:** {tid}\n\n## Task\n{text}\n\n## Where to look\n`docs/context/phases/PHASE_{n}.md`, plus the spec files it references.\n\n"
                  f"## Depends on\nPhase gates: {', '.join('P'+str(d) for d in DEPENDS[n]) or 'none'}.\n\n## Workflow\nBranch `issue-<number>-<slug>`, PR with `Closes #<number>`, CI green, self-audit READY, then merge. See `docs/context/18_GITHUB_WORKFLOW.md`.\n")))
    for n in sorted(gates):
        items = "\n".join(f"- [ ] {a} {t}" for a, t in gates[n])
        planned.append(dict(title=f"[GATE-P{n}] Phase {n} acceptance, report and tag", n=n, labels=[f"phase:p{n}", "type:gate", PRIORITY[n]], ms=MILESTONES[n],
            body=(f"Close this only when every item below is verified with real command output.\n\n## Acceptance\n{items}\n\n## Also\n- [ ] All phase task issues closed\n- [ ] Tests and CI green on main\n- [ ] Audit prompt run, verdict READY\n- [ ] `docs/PHASE_{n}_REPORT.md` written\n- [ ] Tag `phase-{n}-done` pushed\n")))
    for i, text in enumerate(human, 1):
        planned.append(dict(title=f"[HUMAN-{i}] {short(text)}", n=None, labels=["human-task", "type:human", "status:needs-human"], ms=HUMAN_MS,
            body=f"{text}\n\nOnly a human can do this. The agent must not close it unless the human confirms.\n"))
    print(f"Planned: {len(LABELS)} labels, {len(MILESTONES)+1} milestones, {len(planned)} issues.")
    if args.dry_run:
        for p in planned: print(" -", p["title"], p["labels"])
        return
    gh("auth", "status")
    for name, color, desc in LABELS:
        gh("label", "create", name, "--color", color, "--description", desc, "--force")
    existing_ms = {m["title"] for m in json.loads(gh("api", "repos/{owner}/{repo}/milestones?state=all&per_page=100") or "[]")}
    for title in list(MILESTONES.values()) + [HUMAN_MS]:
        if title not in existing_ms:
            gh("api", "repos/{owner}/{repo}/milestones", "-f", f"title={title}")
    existing = {i["title"]: i["number"] for i in json.loads(gh("issue", "list", "--state", "all", "--limit", "500", "--json", "title,number"))}
    created = []
    for p in planned:
        if p["title"] in existing:
            created.append((existing[p["title"]], p["title"])); continue
        cmd = ["issue", "create", "--title", p["title"], "--body", p["body"], "--assignee", "@me", "--milestone", p["ms"]]
        for l in p["labels"]: cmd += ["--label", l]
        url = gh(*cmd).strip()
        num = int(url.rstrip("/").split("/")[-1])
        created.append((num, p["title"])); print("created", url)
    body = "Master list of work. Updated by the bootstrap script.\n\n" + "\n".join(f"- [ ] #{n} {t}" for n, t in created)
    tracker_title = "[TRACKER] ASHA-Voice master task list"
    if tracker_title in existing:
        gh("issue", "edit", str(existing[tracker_title]), "--body", body)
    else:
        gh("issue", "create", "--title", tracker_title, "--body", body, "--assignee", "@me", "--label", "type:gate")
    print("Done.")

if __name__ == "__main__":
    main()
