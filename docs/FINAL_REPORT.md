# Final report

**Project:** ASHA-Voice — voice-first ASHA visit notes with confidence-gated read-back.
**Team:** TALQ. **Event:** Scaler × Wispr Flow, "India Runs on Voice", Round 2.
**Deadline:** 30 November 2026, 23:59 IST.

## What is built

One command starts everything: `docker compose up --build`, then `http://localhost:8080`.
No keys, no accounts, no environment variables, no network at startup.

- Speech in through the browser's recogniser, plus typed input and three sample visits.
- Extraction of name, village, visit type, pregnancy months, blood pressure, weight, baby
  age and symptoms, from Devanagari and romanised Hinglish.
- A per-field status (green / check / wrong) from transcript evidence, alternatives,
  plausibility and a numeral penalty — never from a per-word ASR confidence, which the
  browser does not expose.
- Spoken read-back of uncertain fields only, capped at four, with voice confirmation,
  correction, and a keypad after two unclear answers. A red field cannot be saved
  unconfirmed.
- Seeded danger rules with "assists, never diagnoses".
- Records in IndexedDB with an offline queue and a working **Sync now**; a Records tab
  showing synced/pending; a Metrics tab computed from the records and compared with the
  server's own totals.
- A reproducible evaluation in `backend/eval/`, run with
  `docker compose run --rm api python -m eval.run`.

## Gates

| Phase | Tag | Evidence |
|---|---|---|
| P0 scaffold | `phase-0-done` | `docs/PHASE_0_REPORT.md` |
| P1 language core | `phase-1-done` | `docs/PHASE_1_REPORT.md` |
| P2 confidence, rules, planner, API | `phase-2-done` | `docs/PHASE_2_REPORT.md` |
| P3 frontend flow | `phase-3-done` | `docs/PHASE_3_REPORT.md`, screenshots |
| P4 storage, queue, records, metrics | `phase-4-done` | `docs/PHASE_4_REPORT.md`, A4.1/A4.2 runs |
| P5 evaluation harness | `phase-5-done` | `docs/EVAL_RESULTS.md`, `docs/PHASE_5_REPORT.md` |
| P6 hardening | `phase-6-done` | `docs/PHASE_6_REPORT.md`, `CLEAN_START_OK` |

## Numbers, and their limits

Test half of the evaluation, all noise levels:

| system | silent error | accuracy before → after | read-backs/visit |
|---|---|---|---|
| plain dictation | 40.5% | 59.5% → 59.5% | 0.00 |
| **the gate** | **12.0%** | 59.5% → **85.0%** | 3.62 |
| read everything back | 6.6% | 59.5% → 90.2% | 4.60 |

Targets: silent error at most half of plain — met; four or fewer read-backs — met;
danger-case recall at least 90% — **met at 100.0% on 39 cases**, because the rules are re-run
on the confirmed values before a visit is saved (#116, fixed in D-019).

These are **simulated** recognition errors on 180 track-aware utterances with a simulated
worker. They are not field results and not recogniser accuracy. ANC is the weakest track
at 14.4% silent error; `docs/EVAL_RESULTS.md` keeps that visible.

## Verification actually run

- Backend: **1048 passed, 1 skipped**; `ruff` clean.
- Frontend: **360 passed**; `eslint` and `tsc` clean.
- Clean clone: `CLEAN_START_OK`, health and home page through nginx on 8080.
- Offline visit: pending shown, server count unchanged, then synced (A4.1).
- Metrics: session and server totals identical to a hand count (A4.2).
- Eval: same tables twice locally and twice in the container; the container output is
  byte-identical to the committed `docs/EVAL_RESULTS.md`.
- Danger re-check through nginx: `115/70` with a headache raised nothing; the same visit
  corrected to `150/100` raised `preg_high_bp_headache`.
- Edge inputs: empty and over-long transcripts rejected with 422; implausible numbers go
  red and are read back; the danger rule fires on `150/100` with a headache.

Not run: anything requiring a real microphone, real Chrome transcripts, a Hindi speaker's
review, or a clinician's read of the danger wording.

## Decisions worth knowing

All in `docs/DECISIONS.md`; the ones that shape the product:

- **D-001** core logic in the Python backend, not the browser — testable and evaluable;
  the cost is that extraction needs the backend, stated everywhere it matters.
- **D-017** the numeral penalty applies only to risk-bearing numbers — keeps the Round 1
  claim true (sample (a) reads back one field). **Still needs team sign-off**, Q-001.
- **D-018** no service worker — the queue works without it, and a stale shell is a worse
  demo risk than a missing cache.

## Open, and honest

- **#116** fixed: the rules now re-run on the confirmed values before saving
  (`POST /api/danger`, decision D-019).
- **Q-001** the D-017 scope needs team sign-off because it changes a product claim.
- **H-1** real Chrome transcripts, **H-2** Hindi review of the Devanagari lexicon,
  **H-3** a clinician's glance at danger wording, **H-4** a real microphone run.
- Video, deck and the submission itself: `docs/DEMO_SCRIPT.md`,
  `docs/DECK_OUTLINE.md`, `docs/SUBMISSION_CHECKLIST.md`.

## Reproduce

```bash
docker compose up --build                                  # app on :8080
bash scripts/clean_start_test.sh                           # CLEAN_START_OK
cd backend  && ../.venv/Scripts/python.exe -m pytest -q    # 1048 passed, 1 skipped
cd frontend && npm test                                    # 360 passed
docker compose run --rm api python -m eval.run             # eval tables
```
