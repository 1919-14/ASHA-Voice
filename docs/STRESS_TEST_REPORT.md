# Stress and negative-test report

Measured on a local, freshly started `uvicorn` process with a temporary SQLite
database. **This is a local demo test, not a production capacity test.** No API keys,
no cloud speech/LLM calls, and no real patient data were used.

- Host: Windows, Python 3.11, one uvicorn worker.
- Reproduce: `python scripts/stress_test.py --requests 2000 --concurrency 48`
- The harness starts its own server on a free port, so it does not touch the live Space
  or the normal local database.

## What was exercised

- 42 negative/edge cases: malformed JSON, empty/null/array bodies, missing, blank,
  wrong-type and oversized transcripts, out-of-range and non-finite confidence, invalid
  language/noise/date, too many alternatives, null bytes/emoji/RTL, answer bounds,
  unknown fields, danger/summary/record schema abuse, duplicate/bad sync items,
  federated bounds, unknown routes and wrong methods.
- Mixed load: extraction, answer, metrics, quality and federated-lexicon reads.
- Parallel exact-value extraction (the impossible-temperature fever note).
- Parallel sync of the **same** record id and of **unique** record ids.
- A 500-record volume write, followed by `/api/metrics` over the whole table.
- Health check before and after the run.

## Results

### Negative cases

| Measure | Result |
|---|---:|
| Cases | 42 |
| Passed with the expected status | 42 |
| Unexpected 5xx | 0 |
| Health before / after | 200 / 200 |

All malformed inputs returned a controlled 4xx (mostly 422), not a crash. Oversized
transcripts and invalid enum/date/range values are rejected at the schema boundary.

### Load

| Requests | Concurrency | Duration | Throughput | p50 | p95 | p99 | Max | Errors |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2,000 | 48 | 4.47 s | 447.1 req/s | 106.2 ms | 146.3 ms | 164.1 ms | 175.5 ms | 0 |

A smaller 500-request run at concurrency 32 measured 505.9 req/s, p95 113.3 ms, zero
errors. Absolute throughput varies with the machine; the useful result is that there
were no failed requests and latency stayed in the low hundreds of milliseconds.

### Invariants

| Check | Result |
|---|---|
| 32 parallel exact-note extractions return `temp_c` red at 120 (no silent 48.9°C) | 32/32 |
| 32 parallel syncs of one id | all 200; exactly **1** record added |
| 32 parallel syncs of unique ids | all 200; **32** records added |
| 500-record volume write (5 batches of 100) | all 200; 500 added; 4.69 s |
| `/api/metrics` over 534 records | 200; 14 ms |

The record store is idempotent under concurrent duplicate syncs after the fix below.

## Real bugs found and fixed

1. **NaN/Infinity validation could return a 500 and hang the response.**
   Python accepts `NaN`/`Infinity` in JSON; Pydantic rejected them, then FastAPI's
   default validation response echoed the non-finite input and Starlette's JSON encoder
   raised. A request with `asr_confidence: NaN` produced a 500 and a stalled response.
   Fixed with a sanitising `RequestValidationError` handler in `app/main.py`; it returns
   a normal JSON 422. Covered by `tests/test_api.py` and `tests/test_non_finite.py`.

2. **Concurrent duplicate syncs raced the idempotency check.**
   `Store.save` did `SELECT` then `INSERT`; two concurrent syncs of the same id could
   both pass the check and one hit `UNIQUE constraint failed`, returning 500. This was
   **2 failures out of 32** before the fix. The insert is now `INSERT OR IGNORE` and its
   `rowcount` is the conflict check. Covered by the parallel-store test in
   `tests/test_records.py`.

3. **Non-finite numbers could be stored as garbage.**
   Record `asr_confidence` and free-form field values accepted NaN. SQLite converted
   NaN to NULL, so a stored value could silently become null while its display said
   `nan`; the summary could say `weight nan`. The record, answer, danger and summary
   request schemas now reject non-finite numbers recursively with a 422. Covered by
   `tests/test_non_finite.py` (including nested BP objects).

## Remaining limits and warnings

- **Oversized records are still accepted.** A 100 KB transcript in `/api/records/sync`
  returns 200. The browser normally sends at most 2,000 characters, but the record
  schema has no transcript cap and no reverse-proxy body limit is exercised here. A
  4,000-character cap or a proxy body limit is a sensible follow-up; it was not changed
  in this pass because it tightens the existing record contract.
- `/api/records` deliberately returns only the newest **200** records. `/api/metrics`
  sees the full table (534 records in the volume run). The two counts are not the same
  thing; the UI uses metrics for totals.
- This is a **single-process, single-file SQLite** run. No multi-worker, multi-instance,
  replication or long-soak test was performed. The Space's cold start and free-tier
  sleeping are separate.
- The optional LLM/cloud-speech paths were not exercised (no keys). Network failure,
  real browser microphone behaviour and mobile radio conditions need device tests.
- This is a demo threat model: there is no authentication or per-worker isolation yet.
  The concurrency numbers are not a security or multi-tenant capacity claim.

**Verdict:** stable for human-paced demo visits and for the tested 48-way local burst,
with two real concurrency/serialisation bugs fixed. It is not production-hardened; the
record-size cap and real-device/soak testing remain open.
