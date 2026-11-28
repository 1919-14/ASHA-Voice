# Architecture

This file summarises the system. The full specification is
[`docs/context/04_ARCHITECTURE.md`](context/04_ARCHITECTURE.md); the API is defined by
[`docs/CONTRACT.md`](CONTRACT.md), which is the source of truth and is a byte-identical
copy of [`docs/context/06_API_CONTRACT.md`](context/06_API_CONTRACT.md).

## 1. Runtime shape

```
Browser (Chrome recommended)
  React app
    SpeechRecognition  -> microphone, final transcript + alternatives
    speechSynthesis    -> speaks read-backs
    IndexedDB          -> saved records, offline sync queue
        |
        |  same-origin HTTP
        v
nginx  (web container, published on 8080)
  serves the static build, proxies /api/* to the api container
        |
        v
FastAPI  (api container, port 8000)
  language core, confidence, rules, planner, storage
  SQLite at /data/asha.db inside a named volume
```

Only two containers run by default. Nothing third-party is required, no key is
needed, and no model is downloaded.

`proxy_pass http://api:8000;` has no trailing slash, so nginx forwards the `/api/`
prefix unchanged. Backend routes are therefore registered under `/api` and the
frontend calls `/api/...` with no base URL to configure.

## 2. Layers

| Layer | Responsibility | Location | Tech |
|---|---|---|---|
| L1 Capture | Mic, live transcript, alternatives, silence handling, typed and sample fallbacks | `frontend/src/hooks/useSpeechRecognition.ts` | Web Speech API |
| L2 Language core | Normalise text; Hindi, English and Devanagari numbers; extract fields | `backend/app/nlp/` | Python, JSON lexicons |
| L3 Confidence | Combine signals into a per-field score and green/amber/red | `backend/app/engine/confidence.py` | Python, one config file |
| L4 Rules | Plausibility ranges and danger-sign rules as editable JSON | `backend/app/engine/rules.py` | JSON |
| L5 Planner | Choose read-backs by risk, cap at 4, build prompts | `backend/app/engine/planner.py` | Python templates |
| L6 Dialogue | State machine, TTS read-back, answer handling, keypad fallback | `frontend/src/state/` | React, TypeScript |
| L7 Storage | Local save, sync queue, server records | `frontend/src/storage/`, `backend/app/storage.py` | IndexedDB, sqlite3 |
| L8 Metrics | Totals computed from records that exist | `GET /api/metrics` | Python |
| L9 Eval | Reproducible, seeded evaluation | `backend/eval/` | Python |
| L10 Infra | One-command start, healthchecks, clean-start test | compose, Dockerfiles, `scripts/` | Docker, nginx |

## 3. One visit, end to end

1. The worker taps the mic or a sample chip. The hook collects a final transcript,
   up to three alternatives with confidences, and an utterance-level confidence.
2. The client calls `POST /api/extract`.
3. The backend normalises, extracts, scores each field, applies plausibility rules,
   plans the read-backs (non-green only, maximum four), evaluates danger rules, and
   returns everything in one response.
4. For each planned read-back the client speaks the prompt, listens, and calls
   `POST /api/answer` to classify confirm / reject / correct / unclear.
5. If danger alerts exist, a red banner is shown and spoken.
6. The record is saved to IndexedDB and queued. `POST /api/records/sync` sends it
   when the connection allows.

## 4. What the browser can and cannot tell us

The Web Speech API exposes an utterance-level confidence and, sometimes, alternative
transcripts. It does **not** expose per-word confidence. Field confidence is therefore
built from utterance confidence, agreement across alternatives, match strictness,
lexicon score, a numeral penalty and plausibility. The project never claims per-word
confidence, and no UI copy suggests it.

Because the language core is a server process (D-001), **offline means saving and the
sync queue**. Extraction itself needs the api container. This is stated in the README
and in the demo.

## 5. Repository layout

```
backend/
  app/            main.py, config.py, schemas.py, storage.py
    api/          extract.py, answer.py, records.py, metrics.py, health.py
    nlp/          normalizer.py, numbers.py, lexicon.py, extractor.py
    engine/       confidence.py, rules.py, planner.py, answer.py
    rules/        plausibility.json, danger_rules.json
    data/         hindi_numbers.json, symptoms.json, visit_types.json, ...
  eval/           build_dataset.py, perturb.py, run.py, report.py
  tests/          unit, api and eval tests; fixtures/
frontend/
  src/            main.tsx, App.tsx, screens/, hooks/, state/, api/, storage/,
                  components/, i18n/, styles/
  Dockerfile, nginx.conf, index.html, package.json, package-lock.json
docs/             CONTRACT.md, ARCHITECTURE.md, DECISIONS.md, QUESTIONS.md,
                  HUMAN_TASKS.md, TASKS.md, phase reports, context/
scripts/          clean_start_test.sh
docker-compose.yml
```
