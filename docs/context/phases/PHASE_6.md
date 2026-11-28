# PHASE 6: Hardening and submission readiness (about 3 h)

## Tasks
- [ ] T6.1 Run `scripts/clean_start_test.sh` from a fresh clone; paste real output in the report.
- [ ] T6.2 Grep for keys or env use; confirm zero-env start and full sample flow.
- [ ] T6.3 Manually test: mic denied, speech unsupported (Firefox), backend down, empty transcript, very long transcript, invalid numbers, double-tapping, rapid language toggle.
- [ ] T6.4 Accessibility pass (contrast, focus order, aria labels, 56px targets, 360px).
- [ ] T6.5 `ruff` and `eslint` clean; remove dead code; verify 300+ own lines.
- [ ] T6.6 README final: one-command start, supported browsers (Chrome recommended), what needs network, honest limitations, test commands, how to reproduce eval.
- [ ] T6.7 LICENSE, `.env.example`, `.gitignore`, `.dockerignore` verified.
- [ ] T6.8 `docs/DEMO_SCRIPT.md` matching `12_DELIVERABLES_VIDEO_DECK.md`.

## Acceptance
- [ ] A6.1 `scripts/clean_start_test.sh` passes on a clean clone.
- [ ] A6.2 All tests pass; README instructions work exactly as written; no secrets in git history.
