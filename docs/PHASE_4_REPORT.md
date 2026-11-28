# Phase 4 report: storage, offline queue, records and metrics

**Status:** complete. A visit survives a failed sync, and the numbers on screen come from
the records themselves.

## Acceptance

### A4.1 A visit saves while the sync is blocked, shows pending, and syncs on demand

Driven in Chrome against the real stack by `scripts/browser_check.mjs offline`. Only
`/api/records/sync` is made to fail, because extraction needs the API; claiming a fully
offline visit would be false.

```
serverRecordsBefore: 2
pendingShown: True
savedScreen: "Record save ho gaya. Offline saved, will sync later ... Sync nahi hua, dobara try karein"
serverRecordsWhileBlocked: 2        <- nothing reached the server
syncButtonClicked: True
syncedShown: True
serverRecordsAfterSync: 3           <- it really arrived
recordsTabShowsIt: True             <- and the Records tab shows it as synced
```

### A4.2 Metrics equal a hand calculation

Backend (`tests/test_records.py`, against SQLite through the real endpoints):

```
2 records; fields 2+2=4; auto accepted 2; readbacks 1+2=3; corrections 1;
visits with danger 1; durations 40000 and 20000 ms -> median 30.0 s
```

Frontend (`src/lib/metrics.test.ts`, against the records on the device):

```
visit 1: name green (auto), bp green but corrected (not auto) -> auto 1
visit 2: name green, weight green                              -> auto 2
fields 4, readbacks 3, corrections 1, auto accepted 3, durations 40 s + 20 s -> median 30 s
```

And the two agree in the running app, which is the real check:

```
session: 3 records · 15 fields · 15 auto accepted · 3 asked · 0 corrected · 0.2 s
server:  3 records · 15 fields · 15 auto accepted · 3 asked · 0 corrected · 0.2 s
```

`docs/screenshots/metrics-390.png` is that screen.

## What was built

| Task | Outcome |
|---|---|
| T4.6 | `storage.py`, `POST /api/records`, `POST /api/records/sync`, `GET /api/records`, `GET /api/metrics`; idempotent by id; per-record rejection reasons |
| T4.1 | IndexedDB `records` + `queue`; an in-memory implementation of the same interface |
| T4.2 | `syncQueue`: sends only queued records, keeps rejections with reasons, changes nothing on a network failure; auto-sync on `online`, manual **Sync now** |
| T4.4 | Records tab: name, time, field count, questions asked, corrections, synced/pending badge, and the server's reason when it refused one |
| T4.5 | Metrics tab: session totals from local records, server totals from the API, with a clear message when the server is unreachable |
| T4.7 | 15 backend tests, 9 queue tests, 8 metrics tests |

`docs/RECORDS_API.md` documents the record endpoints. They are an extension: the supplied
contract covers extraction and answers only, and `docs/CONTRACT.md` stays byte-identical.

**T4.3 (service worker) is cut.** It caches the app shell only; the queue works without
it, and a stale shell is a real risk to explain in a three-minute demo. Recorded in
`docs/DECISIONS.md` as D-018.

## Two bugs the phase surfaced

1. **The Saved screen kept saying "will sync later" after a successful sync.** The
   pending flag could only be set at save time, so nothing could clear it. Found by the
   browser check asserting the *screen*, not just the server count. Fixed with a
   `SYNC_SETTLED` action that only the saved phase accepts (#111).
2. **The merge guard counted an unfinished job as done.** An unfinished job reports
   `conclusion: null` or `""` depending on the job type; the guard only knew about null,
   so it stopped waiting early and then refused to merge (#113).

## Honest limitations

- **Extraction still needs the API.** Offline covers saving and syncing only. A visit
  cannot be created with no network at all, and the README says so.
- **The browser check blocks only the sync endpoint**, and says so, rather than staging a
  full outage and implying more.
- **No auth on the records endpoints.** Anyone who reaches the port can read every
  record. Demo only, no real patient data.
- **Real IndexedDB is verified in Chrome, not in jsdom.** The queue logic is tested
  against an in-memory store with the same contract; the browser run is what proves the
  IndexedDB path.
- Median time in the browser run is 0.2 s because a script clicks through the flow. It is
  a real measurement of that flow, not a claim about a person using it.

## Tags

`phase-4-done`
