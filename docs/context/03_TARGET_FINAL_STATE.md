# 03. Target final state and acceptance criteria

## 1. Final state (what exists on submission day)
A public GitHub repo `asha-voice` where a stranger runs `docker compose up --build`, opens `http://localhost:8080` in Chrome and sees the ASHA-Voice home screen. They tap the mic (or a sample button) and speak a visit note such as "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur." The app shows a record card with fields coloured green/amber/red, speaks back only the uncertain fields, accepts "haan" or a corrected value by voice (or a large keypad as fallback), raises a spoken danger-sign prompt when rules match, saves the record to the phone's IndexedDB with a "pending sync" mark, syncs to the backend when online, and shows metrics computed from the stored records. The evaluation harness reproduces tables in `docs/EVAL_RESULTS.md` from a single command. A 3-minute demo video, a text-based deck PDF and (optionally) a live link exist.

## 2. Scope boundaries
IN: the tiny core (Phases 0 to 4), evaluation (5), hardening (6), deliverables (7).
OUT (do not build): user accounts, dashboards beyond the records and metrics tabs, multilingual UI beyond Hindi/English/Hinglish, hosted-LLM dependence, real clinical integrations, payment or identity numbers.

## 3. Acceptance criteria (AC). The agent ticks each only after verifying with a command or test output.

### Hackathon gates (G)
- [ ] **G1** Repo is public-ready, has `LICENSE` (MIT), accurate `README.md`, no secrets in history (`git log -p` grep for key patterns).
- [ ] **G2** `docker-compose.yml` at root; from a fresh clone, `docker compose up --build` succeeds; `http://localhost:8080` shows the main screen.
- [ ] **G3** App starts and the full sample flow works with zero environment variables and no network except Chrome's own speech engine.
- [ ] **G4** At least 300 lines of our own source code (excluding generated and lock files).
- [ ] **G5** `scripts/clean_start_test.sh` passes and its real output is in the final report.
- [ ] **G6** Demo script exists in `docs/DEMO_SCRIPT.md` and fits 3 minutes.
- [ ] **G7** Deck content skeleton exists covering the four required points (agent supplies a text outline; humans finalise).

### Functional (F)
- [ ] **F1** The three sample utterances (Appendix C of `07_ENGINE_SPEC.md`; `data/sample_utterances.json`) extract exactly the expected fields.
- [ ] **F2** Every extracted field has a confidence and status; invalid values are always red.
- [ ] **F3** Read-back plan contains only non-green fields, at most 4, ordered by risk then lowest confidence.
- [ ] **F4** Voice answers work: confirm, reject, correct with value, unclear; two unclear answers open the keypad for that field.
- [ ] **F5** A red field can never be saved unconfirmed, corrected or keypad-entered.
- [ ] **F6** Danger-sign rules fire for samples (a) and (b), not for (c); the spoken text matches the contract; the UI states it assists and does not diagnose.
- [ ] **F7** Saving works offline (IndexedDB), the record shows pending, and Sync now or reconnect marks it synced; the backend is idempotent per client id.
- [ ] **F8** Metrics (session and server totals) are computed from stored records and match a hand calculation in a test.
- [ ] **F9** Failure paths show clear messages and keep samples usable: mic denied, speech unsupported, backend down, silence 4 seconds, empty or junk transcript, invalid numbers.
- [ ] **F10** Language toggle (Hindi, English, Hinglish) changes recognition language and read-back wording; noise toggle (Quiet/Noisy) changes thresholds.

### Quality (Q)
- [ ] **Q1** Backend tests: at least 100 passing. Frontend tests: at least 25 passing (reducer, keypad, queue, API client).
- [ ] **Q2** `ruff` and `eslint` clean; TypeScript strict build with no errors.
- [ ] **Q3** Accessibility: targets at least 56px, contrast reviewed, aria-live status, readable at 360px.
- [ ] **Q4** No dead code; docs match behaviour (README claims are all true).
- [ ] **Q5** Pinned dependencies, lockfiles committed.
- [ ] **Q6** Design follows `17_DESIGN.md`: checks DS1 to DS7 pass (contrast recorded, status not by colour alone, fonts load offline, reduced motion respected).

### Evaluation (E)
- [ ] **E1** `docker compose run --rm api python -m eval.run` reproduces the same tables each time (seeded).
- [ ] **E2** `docs/EVAL_RESULTS.md` has silent error rate, field accuracy before and after, error-flag recall, flag precision, read-backs per visit, share of visits over 4 read-backs, by noise level, for systems A (plain), B (gate), C (read-all), with all assumptions stated.
- [ ] **E3** Gate thresholds are tuned on the development split only and evaluated once on the test split.
- [ ] **E4** Results are labelled as simulated ASR errors; any real transcripts are reported separately with their size.

### Documentation (D)
- [ ] **D1** `docs/CONTRACT.md` equals the implemented API (tests enforce shapes).
- [ ] **D2** `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/QUESTIONS.md`, `docs/HUMAN_TASKS.md`, `docs/PHASE_0..6_REPORT.md`, `docs/FINAL_REPORT.md` exist and are honest.

## 4. Definition of Done
All AC ticked and verified; `scripts/clean_start_test.sh` passes on a fresh clone; the final report lists the human tasks still pending (real mic test, video, deck, submission).
