# ASHA-Voice

Voice-first health records for India's ASHA workers. Speak a home visit in Hindi,
English or Hinglish; the app extracts a structured record, gives every field a
confidence status, and reads back **only the fields it is unsure about** so they can be
confirmed or corrected by voice.

> **Demo only. Not medical advice.**

Built by Team TALQ for the Scaler x Wispr Flow *India Runs on Voice* hackathon, Round 2.

## Status

**Phase 0: scaffold complete, Phase 1 onward in progress.** What exists and is verified
right now:

- a two-container stack that starts with one command and no configuration;
- `GET /api/health` returning `{"status":"ok","version":"0.1.0"}`;
- a React screen with the demo banner, a disabled mic button, and a live health chip;
- a clean-start script that proves the above on a clean stack.

Field extraction, confidence, the voice loop, storage and metrics are **not built yet**.
This README is updated as they land; nothing here is claimed before it runs.

## Run it

```bash
docker compose up --build
```

Open <http://localhost:8080>. No environment variables, no keys, no accounts.

Chrome is recommended: speech recognition and speech synthesis use the browser's own
engines. The app also works with typed input, and every failure path keeps the sample
buttons usable.

## Verify it

```bash
bash scripts/clean_start_test.sh     # fresh stack, health through nginx, prints CLEAN_START_OK
cd backend  && ../.venv/Scripts/python.exe -m pytest      # api tests
cd frontend && npm test                                   # ui tests
cd frontend && npm run lint && npm run build               # eslint and tsc
```

On Linux or macOS the backend interpreter is `.venv/bin/python`.

## How it works

```
Browser  ── SpeechRecognition / speechSynthesis / IndexedDB
   │
   ▼
nginx (port 8080)  ── serves the React build, proxies /api/ unchanged
   │
   ▼
FastAPI (port 8000)  ── language core, confidence, rules, planner, SQLite on a volume
```

The core is a rule engine, not a model: deterministic, testable, no key, no download.

### What the browser does and does not tell us

The Web Speech API exposes an utterance-level confidence and sometimes alternative
transcripts. It does **not** expose per-word confidence. Field confidence combines
utterance confidence, agreement across alternatives, match strictness, lexicon score, a
numeral penalty and plausibility. This project never claims per-word confidence.

### What "offline" means here

Extraction runs on the local api container (decision D-001), so **offline covers saving
records and the sync queue**, not extraction. That limitation is stated here, in the
demo, and on the deck rather than left for a judge to discover.

## Repository map

```
backend/          FastAPI: language core, confidence, rules, planner, storage
  app/  eval/  tests/
frontend/         React + TypeScript build, served by nginx
  src/  Dockerfile  nginx.conf
docs/             CONTRACT.md, ARCHITECTURE.md, DECISIONS.md, QUESTIONS.md,
                  HUMAN_TASKS.md, TASKS.md, phase reports
  context/        the specification this project is built against
scripts/          clean_start_test.sh
docker-compose.yml
```

## Honesty notes

- Danger-sign rules are illustrative and every alert carries `reviewed_by_clinician: false`. They say "consider referral as per protocol" and never diagnose.
- All data is demo data. No real patient information is committed or collected.
- Metrics shown in the app are computed from records actually stored, never typed in.
- The 300-line and test-count claims are checked against the repository, not asserted.

## Licence

MIT. See [LICENSE](LICENSE).
