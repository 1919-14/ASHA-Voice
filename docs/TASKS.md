# Tasks

A copy of [`context/10_TASKS_MASTER.md`](context/10_TASKS_MASTER.md), kept current.
A box is ticked **only** when a command produced the evidence. Anything partial stays
unticked with a note saying what is missing.

Deadline: **Monday 30 November 2026, 23:59 IST.** One submission only.

---

## 0. GitHub bootstrap

- [x] `gh auth status` verified (account `1919-14`, scopes include `repo` and `workflow`); repo `1919-14/ASHA-Voice` exists, public, description and 10 topics set
- [x] Context folder at `docs/context/` (`diff -r` against the source folder: identical); `.github/workflows/ci.yml`, PR template and three issue templates in place
- [x] Bootstrap commit pushed to `main`; CI green on `main` (run 46174808468, all four jobs success)
- [x] `bootstrap_github.py` run: 29 project labels, 9 milestones (P0 to P7 plus Human tasks, all due 2026-11-30), 79 issues plus the tracker, all assigned to `@me`
- [ ] Every later change through issue, branch, PR, CI, self-audit, merge; each phase tagged `phase-n-done`
      → the loop is in use (PRs #81 to #85 merged this way). Phase tags start at the P0 gate.

## 1. Phase completion

- [x] **P0** Scaffold, Docker skeleton, docs copied (`docs/PHASE_0_REPORT.md`, tag `phase-0-done`)
- [x] **P1** Language core (`docs/PHASE_1_REPORT.md`, tag `phase-1-done`)
- [x] **P2** Confidence, rules, planner, answer, API endpoints (`docs/PHASE_2_REPORT.md`, tag `phase-2-done`)
- [ ] **P3** Frontend flow and state machine
- [ ] **P4** Storage, offline queue, records, metrics
- [ ] **P5** Evaluation harness and `docs/EVAL_RESULTS.md`
- [ ] **P6** Hardening, lint, README, clean-start test
- [ ] **P7** Demo script and deck outline

## 2. Tests (minimums)

- [x] Backend: at least 100 tests → **309 passed, 1 skipped** (`pytest -q` in `backend/`)
- [ ] Frontend: at least 25 tests → **4 so far** (`frontend/src/App.test.tsx`)
- [ ] Reducer: every state transition has a test
- [ ] Sample utterances a, b, c pass end to end (backend API test)
- [ ] Offline queue tests (fake-indexeddb)
- [ ] Metrics math test matches a hand calculation
- [ ] Eval metric-math test on a tiny dataset
- [x] `ruff check` clean (run in `backend/`) and `npm run lint` clean (run in `frontend/`)
- [x] `npm run build` has no TypeScript errors (`tsc --noEmit && vite build`)

## 3. Docker and infra

- [x] `docker-compose.yml` at root; `docker compose up --build` works from a fresh clone
      → literal `git clone` into an empty directory: 103 tracked files, no `.env`,
        `up --build` exit 0, health `{"status":"ok","version":"0.1.0"}`.
- [x] Main screen loads at `http://localhost:8080` with "Server connected"
      → headless Chrome `--dump-dom` after JavaScript ran: the DOM contains
        "Server connected", the demo banner and the disabled "Bolo / Speak" button.
- [x] `curl http://localhost:8080/api/health` returns status ok (`{"status":"ok","version":"0.1.0"}`, checked through nginx)
- [x] Works with zero environment variables and no keys (clean-start run had no `.env`)
- [x] `.dockerignore`, lockfiles committed; images build without secrets
- [ ] `docker compose run --rm api python -m eval.run` reproduces tables
- [x] `bash scripts/clean_start_test.sh` prints `CLEAN_START_OK` (exit 0)

## 4. Functional checks

- [ ] Mic button works on Chrome (human-verified)
- [ ] Only non-green fields are read back; maximum 4
- [ ] Confirm, correct, reject, unclear, keypad fallback all work
- [ ] Danger prompt fires for samples a and b, not c
- [ ] Offline save, pending mark, sync on reconnect
- [ ] Failure paths (mic denied, unsupported, backend down, silence, junk) show messages
- [ ] Design checks DS1 to DS7 pass, with contrast and greyscale-status evidence in the Phase 3 report

## 5. Documentation

- [ ] README (one-command start, browsers, what needs network, limitations, test commands, how to reproduce eval)
- [x] `docs/CONTRACT.md` (byte-identical copy of the contract, verified with `cmp`)
- [x] `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/QUESTIONS.md`, `docs/HUMAN_TASKS.md`
- [ ] `docs/PHASE_0..6_REPORT.md`, `docs/FINAL_REPORT.md`
- [ ] `docs/DEMO_SCRIPT.md`, `docs/DECK_OUTLINE.md`
- [x] LICENSE (MIT), `.env.example`

## 6. Hackathon deliverables (humans finish; agent prepares)

- [x] Repo public, no secrets committed (secrets scan job green)
- [ ] 300+ lines of our own code verified
- [ ] Demo video (3 minutes or less) recorded and uploaded
- [ ] Deck PDF with real text covering the four required points
- [ ] Optional live link working
- [ ] A second person cloned and started the app successfully
- [ ] Submitted once before the deadline (target: Mon 30 Nov afternoon)

## 7. Evaluation

- [ ] Seeded dataset (60 utterances, 30 dev, 30 test)
- [ ] Thresholds tuned on dev only, evaluated once on test
- [ ] `docs/EVAL_RESULTS.md` generated with assumptions and the reproduction command
- [ ] Real Chrome transcripts added to fixtures (human) and reported separately if present

## 8. Final acceptance sweep

- [ ] All AC in `context/03_TARGET_FINAL_STATE.md` ticked with evidence in `docs/FINAL_REPORT.md`
