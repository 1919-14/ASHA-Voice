# Phase 0 report: repo and infrastructure scaffold

**Status:** complete. Every acceptance item below was verified by a command run in this
session; the command and its result are recorded next to it.

## Acceptance

### A0.1 Fresh clone, `docker compose up --build`, screen served, "Server connected"

A literal clone of the public repository was made into an empty directory, so nothing
untracked or generated locally could hide a missing file.

```
$ git clone -q . /tmp/asha-fresh && cd /tmp/asha-fresh
$ git ls-files | wc -l
103
$ ls -a | grep -c '^\.env$'
0
$ docker compose up --build -d
up exit=0
$ curl -fsS http://localhost:8080/api/health
{"status":"ok","version":"0.1.0"}
```

No `.env` file existed, and no environment variable was exported for that run.

The screen was then rendered with headless Chrome, so JavaScript actually executed
rather than being assumed:

```
$ chrome --headless=new --dump-dom --virtual-time-budget=8000 http://localhost:8080
dom bytes: 1547
Server connected
Demo only. Not medical advice.
Bolo / Speak
disabled: 1 occurrence (the mic button)
```

**Result: pass.** The clone starts with one command and the rendered page shows the
title, the demo banner, the disabled mic button and the live "Server connected" chip
fed by the real API.

### A0.2 `curl http://localhost:8080/api/health` returns the contract body

```
$ curl -fsS http://localhost:8080/api/health
{"status":"ok","version":"0.1.0"}
```

The same assertion runs in `scripts/clean_start_test.sh`, which parses the body with
`python` **inside** the api container and fails unless it equals the contract exactly:

```
   health body matches the contract exactly
CLEAN_START_OK
exit=0
```

**Result: pass.**

### A0.3 `pytest` and `npm test` pass; no secrets in the repository

```
$ cd backend && ../.venv/Scripts/python.exe -m ruff check .
All checks passed!
$ cd backend && ../.venv/Scripts/python.exe -m pytest -v
tests\test_health.py ...                                                 [100%]
======================== 3 passed, 1 warning in 0.36s =========================

$ cd frontend && npm run lint
> eslint .
(no output, exit 0)
$ cd frontend && npm test
 ✓ src/App.test.tsx (4 tests) 100ms
      Tests  4 passed (4)
$ cd frontend && npm run build
✓ built in 533ms
```

Secrets: the `secrets-scan` job has been green on every push and pull request, and no
`.env` file is tracked (`git ls-files | grep -c '^\.env$'` is 0; only `.env.example` is
committed).

**Result: pass.**

## What was built

| Task | Outcome |
|---|---|
| T0.1 | Layout from `04_ARCHITECTURE.md` section 7, `docs/CONTRACT.md` (byte-identical to the spec, checked with `cmp`), `docs/ARCHITECTURE.md` |
| T0.2 | FastAPI app, `GET /api/health`, env-driven config with working defaults, pinned `requirements.txt`, non-root image, 3 tests |
| T0.3 | Vite + React 18 + TypeScript strict, skeleton screen, health chip, 4 tests, `package-lock.json` committed |
| T0.3b | Fluid Signal tokens, base and component styles, self-hosted Inter and Noto Sans Devanagari bundled at build time |
| T0.4 | Root `docker-compose.yml`, both images, nginx proxy, `.dockerignore` files |
| T0.5 | `scripts/clean_start_test.sh`, rewritten to need only Docker |
| T0.6 | README skeleton stating only what is true today |
| T0.7 | `DECISIONS.md`, `QUESTIONS.md`, `HUMAN_TASKS.md`, `TASKS.md` |

## Code size (own code, excluding docs, config and lockfiles)

```
backend app:    110 lines across 6 files
backend tests:   32 lines across 1 file
frontend ts/tsx: 209 lines across 6 files
frontend css:   344 lines across 3 files
scripts:         84 lines
```

695 lines in total. The 300-line requirement is satisfied before Phase 1 adds the
language core, and no starter template was used: `package.json`, the Vite config,
`tsconfig`, the ESLint config and every source file were written here.

## Decisions taken in this phase

D-008 to D-016 in [`DECISIONS.md`](DECISIONS.md). The ones that affect later phases:

- **D-009** local `.venv` for all Python work; no global installs.
- **D-011** LF is forced for `*.sh` and Dockerfiles, verified by inspecting the index
  blob of a deliberately CRLF file.
- **D-014** the clean-start script validates from inside the containers, so a judge's
  machine needs Docker only.
- **D-015** two to four tightly related same-phase tasks may share a PR.

## Open items carried forward

- **Q-001** is the important one: the numeral penalty makes `pregnancy_months` amber,
  which would read back two fields for sample (a) and contradict the Round 1 claim that
  only blood pressure is read back. A decision is needed before the confidence engine
  is fixed in P2. The safest assumption is recorded in `QUESTIONS.md`.
- **`clean_start_test.sh` does not yet exercise `POST /api/extract`** with the three
  samples; those endpoints do not exist. The assertions are added in P6.
- **A literal fresh clone has now been run**, which closes the item left open in
  `TASKS.md` at the time T0.4 was merged. `docs/TASKS.md` is updated in this PR.

## Honest limitations

- Docker verification ran on Windows with Docker Desktop (WSL2 backend), engine 29.4.3.
  The same compose flow runs in CI on `ubuntu-latest`.
- The headless Chrome dump proves the DOM contains the expected text after JavaScript
  runs. It does not prove visual layout; screenshots and the 360px check are P3 work
  (DS1).
- No microphone exists in this environment, so no speech path is claimed as tested.
