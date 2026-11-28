# Phase 2 report: confidence, rules, planner, answer, endpoints

**Status:** complete. The backend engine now does everything the contract describes.

## Acceptance

### A2.1 `POST /api/extract` for sample (a) returns the contract shape, with a danger alert and BP flagged below 0.85

Real response, `asr_confidence: 0.81`, `today: 2026-11-28`:

```
normalized_transcript: sunita 7 mahine bp 150/100 headache hai gaon rampur
name              Sunita       0.933 green
village           Rampur       0.933 green
pregnancy_months  7            0.933 green
bp                150/100      0.840 amber  [single_asr_alternative, numeral_penalty]
symptoms          [headache]   0.933 green

readback_plan: [bp] "BP 150 by 100, sahi hai?" / "Was the blood pressure 150 over 100?"
danger_alerts: [preg_high_bp_headache] matched [bp, symptoms], reviewed_by_clinician: false
meta: visit_kind antenatal, readback_cap 4, thresholds {green: 0.85, amber: 0.6}
```

Four fields accepted silently, one blood pressure read back, one alert raised. This is
the product claim from Round 1, now produced by the code.

### A2.2 `pytest` passes; response shapes validated against pydantic models mirroring the contract

```
$ cd backend && ../.venv/Scripts/python.exe -m ruff check .
All checks passed!

$ cd backend && ../.venv/Scripts/python.exe -m pytest -q
309 passed, 1 skipped, 1 warning in 0.68s
```

Phase 1 ended at 149 tests, so this phase added **160**. The contract is enforced
structurally: `ExtractResponse`, `FieldOut`, `ReadbackOut`, `DangerAlertOut`,
`MetaOut`, `AnswerRequest` and `AnswerResponse` are the models the endpoints return, and
tests assert the exact key sets.

### A2.3 No network access

No HTTP client in `app/`; the only I/O is reading three JSON files from disk at startup
and an in-memory cache afterwards.

## What was built

| Task | Outcome |
|---|---|
| T2.1 | `engine/confidence.py` + `engine/config.py`; arithmetic pinned by tests |
| T2.2 | `engine/rules.py`; plausibility and four danger rules from JSON |
| T2.3 | `engine/planner.py`; non-green only, risk then confidence, cap 4, both prompts |
| T2.4 | `engine/answer.py`; confirm, reject, correct, unclear |
| T2.5 | `POST /api/extract`, `POST /api/answer`; 422 on bad input, never 500 |
| T2.6 | 160 tests including the phase-acceptance cases |

## Required behaviours, each with a test

| Requirement | Verified by |
|---|---|
| invalid BP is red and asked first | `test_invalid_bp_is_red_and_asked_first` |
| at most 4 read-backs | `test_plan_never_exceeds_four`, `test_cap_is_four` |
| noisy mode adds read-backs | `test_noise_and_lower_asr_add_readbacks` |
| green fields never planned | `test_green_fields_are_never_planned` |
| danger fires for a and b, not c | three sample tests plus context-filtering tests |
| samples extract exactly the expected fields | full dict equality in `test_api.py` |

## Two bugs the work surfaced

1. **Devanagari word boundaries (found in P1, fixed here in effect).** `\b` does not
   treat Devanagari vowel signs as word characters, so `बीपी 150/100` and `7 महीने`
   silently produced nothing. Fixed with explicit lookarounds in `nlp/patterns.py`.
2. **"samajh nahi aaya" read as a rejection.** The phrase means "I did not catch that",
   but it contains the negation word, so the classifier returned `reject` and the app
   would demand a new value for a value that may have been right. Such phrases are now
   checked before the reject list and return `unclear`, so the app re-asks.

## Decisions

- **D-017** the numeral penalty applies only to `bp`, `weight_kg`, `baby_age_days` and
  `next_visit`. Recorded as an assumption in Q-001 and **still awaiting team sign-off**,
  because it narrows a rule in the spec. Two tests pin the behaviour and one end-to-end
  test on sample (a) asserts that exactly one field is read back.

## Honest limitations

- Thresholds are the spec's defaults, never tuned. Fitting belongs to P5 on the dev split.
- Noisy mode changes the green bar, not the score. It only adds read-backs when the
  browser also reports lower confidence; the test says so explicitly rather than
  pretending noise alone changes the outcome.
- `/api/answer` uses the server's clock for relative dates, because the contract gives
  it no `today`.
- The four danger rules remain illustrative and unreviewed (H-3).
- Nothing is persisted yet; that is P4.
