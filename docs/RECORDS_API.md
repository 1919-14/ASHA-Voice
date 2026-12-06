# Records API

An extension beyond the supplied contract. `docs/CONTRACT.md` is a byte-identical copy
of the contract we were given and stays that way; this file documents what we added on
top, and `backend/tests/test_records.py` enforces every shape below.

## Why it exists

The contract covers extraction and answers. It says nothing about keeping a record, so
the app had nowhere to sync to. These four endpoints close that gap.

## `POST /api/records`

Saves one record. **Idempotent by `id`**: the same id twice creates nothing the second
time and returns `created: false`.

```json
{ "id": "visit_abc", "created": true }
```

## `POST /api/records/sync`

Saves a batch. Each record is validated on its own, so one bad item cannot sink the
rest. Invalid records come back with reasons and stay in the browser's queue.

```json
{
  "records": [ { "id": "visit_abc", "saved_at": "...", "fields": [], "...": "..." } ]
}
```

```json
{
  "accepted": ["visit_abc"],
  "rejected": [ { "id": "visit_bad", "reasons": ["saved_at: must be an ISO-8601 timestamp"] } ]
}
```

An id that is already stored counts as accepted: the browser may retry after a lost
response, and retrying must be safe.

## `GET /api/records`

Newest first, up to 200.

```json
{ "records": [ { "id": "...", "received_at": "...", "...": "..." } ], "count": 1 }
```

## `GET /api/metrics`

Every number is computed from the stored rows, never from an incremented counter.

```json
{
  "records": 2,
  "fields": 4,
  "fields_auto_accepted": 2,
  "fields_readback": 3,
  "corrections": 1,
  "visits_with_danger": 1,
  "median_seconds": 30.0
}
```

| Field | Meaning |
|---|---|
| `records` | records stored |
| `fields` | field records across all visits |
| `fields_auto_accepted` | fields that were green and never corrected |
| `fields_readback` | questions actually asked, summed over visits |
| `corrections` | values replaced by the worker |
| `visits_with_danger` | visits that raised at least one rule |
| `median_seconds` | median save-to-saved duration, `null` when no visit recorded one |

## Record shape

| Field | Type | Notes |
|---|---|---|
| `id` | string | browser-generated, 1–100 chars, the idempotency key |
| `saved_at` | string | ISO-8601; a non-date is rejected |
| `visit_kind` | string | e.g. `antenatal`, `newborn` |
| `transcript` | string | what was said, normalised |
| `lang` | `hi` \| `en` \| `hinglish` | |
| `noise_level` | `low` \| `high` | |
| `asr_confidence` | number \| null | utterance-level only |
| `fields` | array | `{name, value, display, status, corrected}` |
| `skipped` | array | `{field, reason}` for a condition question the worker declined |
| `conditions_active` | string[] | the patient's conditions after this visit (PROD-4) |
| `corrections` | int ≥ 0 | |
| `readbacks` | int ≥ 0 | |
| `alerts` | string[] | rule ids that fired |
| `duration_ms` | int ≥ 0 \| null | time from starting a visit to saving it |
| `summary` | string ≤ 600 | two sentences, from `POST /api/summarize` |

## Editing a record

`PUT /api/records/{id}` accepts any of `fields`, `summary`, `corrections`. It returns
`{"id": "...", "updated": true}`, or `updated: false` for an unknown id. The browser
saves to IndexedDB first, so the records screen works offline; the request is best
effort. The transcript and original timings are not editable.

## Storage

SQLite at `/data/asha.db` in the container, created on first use rather than at
import, so starting the process touches nothing. `ASHA_DB_PATH` overrides the path for
tests only; the app needs no configuration to run.

## Limits

- Single writer, no auth, no accounts: this is a demo, not a deployment. Anyone who can
  reach the port can read every record, so no real patient data goes in it.
- No pagination beyond the 200-record cap, and no deletion.
