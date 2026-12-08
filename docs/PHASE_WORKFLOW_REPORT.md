# Workflow phase report

Date: 2026-12-08. Base branch: `finale`. Release version: **0.2.2** (workflow baseline 0.2.0).

This report covers the workflow tickets E1, E2, F1, F2, F3, G1 and G2. Every number below
is either the output of a command in this session or is copied from the generated
`docs/EVAL_RESULTS.md`. Simulated numbers are labelled as simulated.

## What shipped

| Ticket | Status | What exists |
|---|---|---|
| E1 register-style summary | delivered | Device-local pregnant/newborn tables, missing values as `—`, A4 landscape print CSS, UTF-8 CSV with stable columns, quote/newline handling and formula-injection escaping. Reached from Tracker. Explicitly not an official RCH/NHM register. |
| E2 monthly milestones | delivered | ANC, institutional delivery, HBNC (6, or 7 after caesarean) and immunisation counts from stored visits. All amounts are null and all sources empty, so no money renders. |
| F1 failed-extraction tray | delivered | Exact raw note, alternatives, language, noise and ASR confidence stored in IndexedDB with `needs_review`; retry and delete; no server call on the failure path. |
| F2 offline-lite | delivered | Digit-only BP/weight/temperature/baby age/Hb/pregnancy months; every field amber with `offline_lite`; Review says **Offline, limited**; later server result replaces and deduplicates. |
| F3 local audio queue | delivered | Short clips stay in a separate worker-scoped IndexedDB store; explicit delete; no-key manual-review mode; cloud only with the existing key plus a per-clip consent tick. No audio in sync, logs, federated payloads or PWA precache. |
| G1 track-aware evaluation | delivered | 180 seeded utterances (60 ANC / 60 HBNC / 60 GENERAL), 60-case router set, per-track tables, generated report. |
| G2 final docs | delivered | This report, README/deck/task updates, version note, release check. |

## Real outputs

### Backend

```text
$ cd backend && python -m ruff check .
All checks passed!

$ cd backend && PYTHONIOENCODING=utf-8 python -m pytest -q
1048 passed, 1 skipped
```

### Frontend

```text
$ cd frontend && npm run lint
(no output; exit 0)

$ cd frontend && npm test -- --run
Test Files  51 passed (51)
Tests       363 passed (363)

$ cd frontend && npm run build
tsc --noEmit && vite build -> built successfully
```

### Evaluation

```text
$ cd backend && python -m eval.run
written to docs/EVAL_RESULTS.md
```

Two consecutive `eval.run` runs produced the same SHA-256. The committed report also
contains the separately generated calibration and risk-coverage blocks.

The report is labelled **simulated** at the top. It is not real recogniser accuracy and
not a field study.

## Evaluation summary

System B (this product), all noise levels, simulated test split:

| metric | value |
|---|---:|
| silent error | 12.0% |
| accuracy before → after | 59.5% → 85.0% |
| read-backs per visit | 3.62 |
| visits over the cap of four | 0.0% |
| danger recall | 100.0% on 39 cases |
| router accuracy | 60/60 |

Per-track (system B, all noise):

| track | visits | fields | silent error | accuracy before | accuracy after | read-backs/visit |
|---|---:|---:|---:|---:|---:|---:|
| ANC | 90 | 450 | 14.4% | 58.4% | 82.9% | 3.32 |
| HBNC | 90 | 360 | 11.9% | 59.2% | 84.7% | 3.81 |
| GENERAL | 90 | 360 | 9.2% | 61.1% | 87.8% | 3.73 |

ANC is the weakest track. That is stated here and in the generated report rather than
hidden in the overall average.

## Before / after on the failing paths

- **Network failure during extraction.** Before F1 the note was lost and the flow showed
  only a generic failure. After F1 the exact text is in **Notes needing review** on the
  device, with retry and delete, and that path makes no server request.
- **API unreachable with a digit note.** Before F2 the same generic failure remained.
  After F2 a note such as `BP 150/100, weight 55 kg, temp 102, baby 12 days, Hb 9.4,
  pregnancy 7 mahine` produces six amber fields, all read back, behind an **Offline,
  limited** banner. A 4xx is not treated as offline. Restoring the API replaces the values
  and reasons with the server result and leaves one field per name.
- **Tracker.** Before E1/E2 the worker could see deadlines but had no printable summary
  and no monthly milestone view. After E1 a printable register-style summary is reachable
  from Tracker; after E2 the same tab counts the month's workflow milestones without ever
  showing an unsourced amount.
- **Free-text failure.** A failed free-text note is preserved as text, not audio. The
  service worker does not cache it.

## Screenshots and layout

The repository already contains real screenshots produced by
`node scripts/browser_check.mjs` for home, review, verify, danger, saved, records,
metrics, help and transparency at phone and desktop widths. They load from
`docs/screenshots/` in the built app/help page. The new summary screen has print CSS and
was not captured on a physical phone in this session; H-24 is the human check for print
and CSV behaviour. No mocked HTML screenshot was added.

The last recorded layout checks at 390px and 1280px found zero horizontal overflow. The
mobile install-dialog fix was checked against the live Space in headless Chrome at a
360×800 viewport: the open panel measured `left=12`, `right=348` and the document
`scrollWidth` stayed `360`, so it no longer runs off the left edge. The rest of the
layout was not re-run after every final docs edit; this is a documentation release, not
a new layout.

## Audio queue limits

- The clip is stored in `asha-voice-audio`, separate from visits and from the sync
  queue. It is never logged, federated or precached.
- Delete removes the blob and its list row. A successful transcription deletes the clip
  before extraction starts.
- Without the existing STT capability the queue is manual-review only; with it, each
  clip still needs its own consent tick before transcription.
- H-26 is the remaining physical-phone check: record, stop at 30 s, delete, and the
  optional consent path.

## Pending human tasks

- H-23: enter an official milestone amount and source, or leave money hidden.
- H-24: check the register summary against a paper register, including print and CSV.
- H-25: try a failed note and the limited offline fallback with the API down/up.
- H-2/H-19: native Hindi review of Devanagari entries.
- H-20/H-22: real phone cloud speech and PWA install/update check.
- Clinician review of danger wording and thresholds (`reviewed_by_clinician: false`).

## Release verification

- HF `/api/health` returns `{"status":"ok","version":"0.2.2"}`. `/`, `/admin`, `/icon.svg`,
  `/icons/favicon.ico` and the asset CSS all returned 200.
- APK workflow run `48140366592` completed successfully. The release asset is 5,307,549
  bytes, SHA-256 `dadb64f2824119c68020bcd0eb4311a9c27da00db08ffab977a02c17ca48b4d0`,
  and bundles the same `index-C8YAi5fC.css` as the live Space.
- The built APK manifest contains `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`,
  `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION`; the workflow also replaces the
  Capacitor launcher, adaptive and splash resources with the ASHA-Voice mark.
- The 0.2.2 follow-up adds the login and signed-in language switch, the blurred install
  sheet, plain-language worker copy and the A-pulse logo. Frontend: 51 files / 363 tests.

## Known limits

- The APK is built by GitHub Actions because there is no local Android SDK/device in this
  environment; physical behaviour is unverified.
- HF stores SQLite at `/tmp/asha.db`; accounts and activity can disappear when the Space
  filesystem is replaced. This is a demo deployment, not durable production storage.
- No admin MFA or password reset. The debug APK is not Play Store-ready.
- Clinical rules are illustrative and not diagnostic.
