# PHASE 4: Persistence, offline queue, records and metrics (about 3 h)

**Goal:** save locally, sync later, and show honest metrics.

## Tasks
- [ ] T4.1 Frontend: idb stores `records` and `queue`; save on SAVE; pending/synced marks.
- [ ] T4.2 Sync logic: auto on `online` event and a "Sync now" button; `POST /api/records/sync`; remove accepted items; keep rejected with reason.
- [ ] T4.3 Optional minimal service worker caching the app shell; keep the IndexedDB queue even if the worker is dropped.
- [ ] T4.4 Records tab (supervisor view): list with status (synced/pending), read-back count, correction count.
- [ ] T4.5 Metrics tab: session metrics from local records (records saved, fields auto-accepted, read back, corrected, median time per record) and "Server totals" from `GET /api/metrics`.
- [ ] T4.6 Backend: `storage.py` (sqlite3 at `/data/asha.db`, tables created at startup); `POST /api/records`, `POST /api/records/sync`, `GET /api/records`, `GET /api/metrics`; idempotent by id; per-record validation reasons.
- [ ] T4.7 Tests: backend idempotency, validation, metrics math; frontend queue logic with fake-indexeddb.

## Acceptance
- [ ] A4.1 With the network off after first load, a sample visit saves and shows pending; reconnect and Sync now marks it synced and it appears in `GET /api/records`.
- [ ] A4.2 Metrics equal a hand calculation in a test.
## Honest limit
Extraction needs the backend and Chrome's speech engine may need network. The claim is offline saving and later sync only. Say so in the README.
