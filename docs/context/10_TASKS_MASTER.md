# 10. Master task list (tick only what you verified)

Legend: [ ] not done, [x] done and verified with command output. Keep this file updated (copy to `docs/TASKS.md` in the repo).

## 0. GitHub bootstrap (Step 0, before any code)
- [ ] `gh auth status` verified; repo `asha-voice` exists on GitHub (public) with description and topics
- [ ] Context folder placed at `docs/context/`; `.github/workflows/ci.yml`, PR template and issue templates in place
- [ ] Bootstrap commit pushed to `main`; CI green on `main`
- [ ] `bootstrap_github.py` run: labels, milestones P0 to P7 and Human tasks, one issue per task, gate issues, human issues, `[TRACKER]` issue; all assigned to the owner
- [ ] Every later change goes through issue, branch, PR, CI, self-audit, merge; each phase tagged `phase-n-done`

## 1. Phase completion
- [ ] **P0** Scaffold, Docker skeleton, docs copied (see `phases/PHASE_0.md`)
- [ ] **P1** Language core (normaliser, numbers, extractor)
- [ ] **P2** Confidence, rules, planner, answer, API endpoints
- [ ] **P3** Frontend flow and state machine
- [ ] **P4** Storage, offline queue, records, metrics
- [ ] **P5** Evaluation harness and `docs/EVAL_RESULTS.md`
- [ ] **P6** Hardening, lint, README, clean-start test
- [ ] **P7** Demo script and deck outline

## 2. Tests (minimums)
- [ ] Backend: `docker compose run --rm api pytest` passes, at least 100 tests
- [ ] Frontend: `cd frontend && npm test` passes, at least 25 tests
- [ ] Reducer: every state transition has a test
- [ ] Sample utterances a, b, c pass end to end (backend API test)
- [ ] Offline queue tests (fake-indexeddb): save, pending, sync, idempotency
- [ ] Metrics math test matches a hand calculation
- [ ] Eval metric-math test on a tiny dataset
- [ ] `ruff check` clean; `npm run lint` clean; `npm run build` has no TypeScript errors

## 3. Docker and infra
- [ ] `docker-compose.yml` at root; `docker compose up --build` works from a fresh clone
- [ ] Main screen loads at `http://localhost:8080` with "Server connected"
- [ ] `curl http://localhost:8080/api/health` returns status ok
- [ ] Works with zero environment variables and no keys
- [ ] `.dockerignore`, lockfiles committed; images build without secrets
- [ ] `docker compose run --rm api python -m eval.run` reproduces tables
- [ ] `bash scripts/clean_start_test.sh` prints `CLEAN_START_OK`

## 4. Functional checks (manual or scripted)
- [ ] Mic button works on Chrome (human-verified); typed and sample paths work everywhere
- [ ] Only non-green fields are read back; maximum 4
- [ ] Confirm, correct, reject, unclear, keypad fallback all work
- [ ] Danger prompt fires for samples a and b, not c
- [ ] Offline save, pending mark, sync on reconnect
- [ ] Failure paths (mic denied, unsupported, backend down, silence, junk) show messages

- [ ] Design checks DS1 to DS7 (`17_DESIGN.md`) pass, with contrast and greyscale-status evidence in the Phase 3 report

## 5. Documentation
- [ ] README (one-command start, browsers, what needs network, limitations, test commands, how to reproduce eval)
- [ ] `docs/CONTRACT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `QUESTIONS.md`, `HUMAN_TASKS.md`
- [ ] `docs/PHASE_0..6_REPORT.md`, `docs/FINAL_REPORT.md`
- [ ] `docs/DEMO_SCRIPT.md`, deck outline in `docs/DECK_OUTLINE.md`
- [ ] LICENSE (MIT), `.env.example`

## 6. Hackathon deliverables (humans finish; agent prepares)
- [ ] Repo public, README accurate, no secrets
- [ ] 300+ lines of own code verified
- [ ] Demo video (<= 3 minutes) recorded and uploaded (public or unlisted)
- [ ] Deck PDF with real text covering the four required points
- [ ] Optional live link working
- [ ] A second person cloned and started the app successfully
- [ ] Submitted once before the deadline (target: Mon 30 Nov afternoon)

## 7. Evaluation
- [ ] Seeded dataset (60 utterances, 30 dev, 30 test)
- [ ] Thresholds tuned on dev only, evaluated once on test
- [ ] `docs/EVAL_RESULTS.md` generated with assumptions stated and the reproduction command
- [ ] Real Chrome transcripts added to fixtures (human) and reported separately if present

## 8. Final acceptance sweep
- [ ] All AC in `03_TARGET_FINAL_STATE.md` ticked with evidence in `docs/FINAL_REPORT.md`
