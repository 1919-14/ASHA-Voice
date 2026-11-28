# Phase 6 report: hardening and submission readiness

**Tag:** `phase-6-done` · **Gate issue:** #63 · Tasks: #45-#51 (T6.8 moved to P7)

## A6.1 — clean start on a fresh clone

Cloned `main` into an empty directory, then ran the script there, so nothing from the
working tree could hide a missing file:

```
Cloning into '.tmp-cleanstart'...
 Image tmp-cleanstart-api Built
 Image tmp-cleanstart-web Built
 Container tmp-cleanstart-api-1 Healthy
== waiting for the api healthcheck ==
== GET /api/health through nginx on port 8080 ==
   {"status":"ok","version":"0.1.0"}
   health body matches the contract exactly
== GET / serves the app ==
   home page contains ASHA-Voice
App was reachable at http://localhost:8080 with zero configuration.
CLEAN_START_OK
```

Exit status 0. No keys, no `.env`, nothing exported, project name decided only by the
directory.

## A6.2 — tests, lint, and no secrets

| Check | Result |
|---|---|
| `pytest -q` (backend) | **338 passed, 1 skipped** |
| `npm test` (frontend) | **118 passed** |
| `ruff check .` | clean |
| `eslint .` | clean |
| `tsc --noEmit` / `npm run build` | clean |
| Own source lines | **7,424** (requirement: 300+) |

Secret sweep: `git grep` for `api_key`, `secret`, `password`, `token` assigned to a
literal finds nothing. The only environment read in source is `ASHA_DB_PATH`, optional,
defaulted, and set by the Dockerfile to the mounted volume. The app starts with all of
it unset.

## T6.3 — the awkward inputs, against the running stack

| Input | Result |
|---|---|
| empty transcript | `422` `string_too_short` with a readable message |
| 5,000-character transcript | `422` `string_too_long`, capped at 2,000 |
| `BP 900/400, 99 mahine` | both fields `red`, both planned for read-back |
| `BP 150/100` with headache | the seeded rule `preg_high_bp_headache` fires |

Microphone denied, speech unsupported (Firefox), and the keypad-after-two-unclear-answers
path are covered by the frontend tests added in P3 and were driven in Chrome then; they
were not re-driven by hand today. Double-tap and rapid language toggle are covered by the
reducer tests (`VISIT_START` while already started is idempotent).

## T6.4 — accessibility and layout, re-checked today

`node scripts/browser_check.mjs layout` passes against the running build: no horizontal
overflow at 360 px. The contrast measurements (6.47:1 at the tightest pair), the
greyscale screenshot, and the focus-order walk come from the P3 gate and are unchanged by
P4-P6, which added tabs and eval code, not screens.

## T6.5 — dead code

- `ruff` and `eslint` are clean with no suppressions added.
- The service worker was cut in P4 (D-018); no dead stub remains.
- `backend/eval` is new and exercised by 14 tests and the reproduction command.

## T6.6 — README

Updated and true as of this gate: one-command start, Chrome recommended with the reason,
what needs network, the limits (extraction needs the backend, records survive offline),
the test commands with current counts, the eval reproduction command, and the numbers with
the danger-recall miss stated next to them.

## T6.7 — housekeeping files

`LICENSE` (MIT), `.env.example` (documents that every value is optional),
`.gitignore` (dist, node_modules, dev DBs, scratch files), `backend/.dockerignore` and
`frontend/.dockerignore` all verified present and correct.

## T6.8 — moved

The demo script is written with the P7 deliverables (#52), in the same pass as the deck
outline, so the two cannot disagree with each other.

## Still open, deliberately

**#116** — danger rules are not re-evaluated after a correction. (Fixed after this gate,
D-019: `POST /api/danger` re-runs the rules on the confirmed values.) Found by the P5
evaluation, kept open, and stated in the README rather than quietly dropped. It is not a
hardening task; fixing it changes scoring behaviour and needs its own tests.

## Needs a human

H-1 real Chrome transcripts, H-2 Hindi review, H-3 clinician glance at the danger wording,
H-4 a real microphone. None of these can be closed by the agent, and none is claimed.
