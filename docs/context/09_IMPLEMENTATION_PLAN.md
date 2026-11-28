# 09. Detailed implementation plan

## 1. Strategy
Build the tiny core first and make it excellent: speech in, record out, read back only the uncertain fields, voice correction, danger prompt, offline save, honest metrics. Everything else is optional. Backend engine (L2 to L5) and frontend flow (L1, L6) are developed in parallel against `06_API_CONTRACT.md`. Quality gates after every phase prevent rework at the end.

## 1A. Delivery mechanism
All work is tracked as GitHub issues and delivered by small PRs with CI and auto-merge, as defined in `18_GITHUB_WORKFLOW.md`. `main` is always the safe baseline; phases are tagged `phase-n-done`.

## 2. Phases at a glance
| Phase | Deliverable | Est. hours | Depends on | Gate |
|---|---|---|---|---|
| P0 | Repo, Docker, skeletons, docs copied | 1.5 | none | Fresh clone starts; health through nginx |
| P1 | Language core: normaliser, numbers, extractor | 4 | P0 | 60+ tests; 3 samples extract correctly |
| P2 | Confidence, rules, planner, answer, endpoints | 3 | P1 | Contract-shaped responses; danger alerts |
| P3 | Frontend flow and state machine | 6 | P0 (mocks), P2 (real) | 3 samples run end to end on real backend |
| P4 | Storage, offline queue, records, metrics | 3 | P2, P3 | Offline save then sync verified |
| P5 | Evaluation harness and results | 3 | P2 | Reproducible tables |
| P6 | Hardening, clean-start test, lint, README | 3 | all | `clean_start_test.sh` passes |
| P7 | Deliverables support: demo script, deck outline | 1 | P6 | Docs exist and are honest |

## 3. Schedule (compressed for the real deadline)
| When | Plan |
|---|---|
| Sat 28 Nov | P0, P1, P2 (backend), P3 frontend in parallel with mocks; capture real Chrome transcripts (human) |
| Sun 29 Nov | Finish P3 against the real backend; P4; P5; P6 first full clean-start run; humans record test utterances and demo takes |
| Mon 30 Nov | Fix only critical issues; final clean-start from a fresh clone; humans finish video, deck, submission **by afternoon**, not at 11:59 pm |
If time slips, apply `14_RISKS_AND_CUT_LIST.md` in order. Never cut the tiny core.

## 4. Work breakdown by area

### Backend (P0 to P2, P4 server part)
1. App skeleton, config, pydantic schemas mirroring the contract.
2. Data files: numbers, symptoms, visit types, villages, names, plausibility, danger rules (use `data/` seeds).
3. `numbers.py`: parse Roman Hindi, English, digits, Devanagari digits; composites and fractions.
4. `normalizer.py`: lowercase, variants, separators, number conversion, change log.
5. `extractor.py`: per-field rules, spans, match type, fuzzy name/village match.
6. `confidence.py` (+ single config file), `rules.py`, `planner.py`, `answer.py`.
7. Endpoints: extract, answer, records, sync, metrics, health; 422 on bad input.
8. `storage.py`: sqlite3, create tables at startup, idempotent upserts, metrics queries.

### Frontend (P0, P3, P4 client part)
1. Vite React TS scaffold; i18n strings (hinglish, en, hi labels).
2. Hooks: speech recognition (alternatives, confidence, silence timers, support detection), speech synthesis (voice choice, fallback to text).
3. API client (typed), mock mode behind `VITE_USE_MOCKS=true` only.
4. Reducer state machine with tests; screens: Home, Listening, Review, Verify, Keypad, Danger, Saved, Records, Metrics.
5. Storage: idb stores `records` and `queue`; sync logic; online/offline chip; optional service worker.
6. Accessibility and failure paths.

### Evaluation (P5)
Seeded dataset builder, ASR-noise perturbation, three systems (A plain, B gate, C read-all), simulated worker, metrics, report generator, reproduction command.

### Infra (P0, P6)
Compose, Dockerfiles, nginx, healthchecks, `.dockerignore`, clean-start script, README, LICENSE.

## 5. Quality gates
After each phase: run all tests; run the acceptance list in `phases/PHASE_n.md`; self-audit (`16_REVIEW_PROTOCOL.md`); write `docs/PHASE_n_REPORT.md`; tick `10_TASKS_MASTER.md`; commit and merge.

## 6. Iteration after P6
Run the full AC sweep from `03_TARGET_FINAL_STATE.md`. For each unchecked AC: fix, retest, tick. Then spend remaining time on the improvement list in `13_AUTONOMY_AND_DECISIONS.md` in priority order, logging decisions.

## 7. Parallel agents (optional)
Agent 1: backend P1 to P2. Agent 2: frontend P3 using mocks. Agent 3 (later): P5 evaluation. They share only `docs/CONTRACT.md`. Merge to `main` after each gate; resolve conflicts in favour of the contract.
