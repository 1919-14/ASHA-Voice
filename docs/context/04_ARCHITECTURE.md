# 04. Architecture

## 1. Runtime shape
```
Browser (Chrome recommended)
  React PWA  -- SpeechRecognition (mic)  -- speechSynthesis (voice)  -- IndexedDB (records, queue)
      |  HTTPS/HTTP same-origin
      v
nginx (web container, port 8080)  -- serves static build; proxies /api/* -->
FastAPI (api container, port 8000)  -- language core, confidence, rules, planner, storage (SQLite in a volume)
```
Only two containers run by default. No third-party service is required. SQLite lives in a Docker named volume mounted at `/data`.

## 2. Layers
| Layer | Responsibility | Location | Tech |
|---|---|---|---|
| L1 Capture | Mic, live transcript, alternatives, silence handling, typed and sample fallbacks | `frontend/src/hooks/useSpeechRecognition.ts` | Web Speech API |
| L2 Language core | Normalise text; Hindi/English/Devanagari numbers; extract fields | `backend/app/nlp/` | Python, rapidfuzz, JSON lexicons |
| L3 Confidence | Combine signals into field confidence and green/amber/red | `backend/app/engine/confidence.py` | Python, one config file |
| L4 Rules | Plausibility ranges; danger-sign rules as editable JSON | `backend/app/engine/rules.py`, `backend/app/rules/*.json` | JSON |
| L5 Planner | Choose read-backs by risk, cap 4, build prompts | `backend/app/engine/planner.py` | Python templates |
| L6 Dialogue | State machine, TTS read-back, answer handling, keypad fallback | `frontend/src/state/`, `screens/` | React, TypeScript, speechSynthesis |
| L7 Storage | Local save, sync queue, server records | `frontend/src/storage/`, `backend/app/storage.py` | idb, sqlite3 |
| L8 Metrics | Session and server totals from real records | frontend tab, `GET /api/metrics` | Computed, never typed in |
| L9 Eval | Reproducible, seeded evaluation | `backend/eval/` | Python |
| L10 Infra | One-command start, healthchecks, clean-start test | compose, Dockerfiles, `scripts/` | Docker, nginx |

## 3. Data flow for one visit
1. Worker taps mic (or a sample). The hook collects a final transcript, up to 3 alternatives with confidences, and the utterance-level confidence.
2. Client calls `POST /api/extract` with transcript, alternatives, asr_confidence, lang, noise_level, today.
3. Backend: normalise (digits, number words, separators), extract fields, score each field, apply plausibility rules, plan read-backs (non-green only, max 4), evaluate danger rules, return everything.
4. Client shows the record card. For each planned read-back: speak the prompt, listen for the answer, call `POST /api/answer` to classify (confirm, reject, correct, unclear) and parse a corrected value. Update field and counters.
5. After verification: if danger alerts exist, show red banner and speak the message. Then save to IndexedDB, add to queue, show pending.
6. When online (or on "Sync now"): `POST /api/records/sync`; mark synced on accepted. Metrics tab reads local records and `GET /api/metrics`.

## 4. Confidence signals (browser reality)
The browser speech API gives an utterance-level confidence and optional alternative transcripts. It does NOT give per-word confidence. Our confidence therefore combines: utterance confidence, agreement across alternatives, match strictness, lexicon match score, numeral penalty, and plausibility validity. Never claim per-word confidence.

## 5. Key design decisions (initial; the agent may refine and must log changes)
- **D-001 Core logic in Python backend, not in the browser.** Reason: testable, evaluable, matches our stack, easy to reach 300+ lines. Consequence: extraction needs the backend (local in Docker); offline = saving and sync queue only. The deck must say so.
- **D-002 Rule-based extraction, no LLM on the default path.** Reason: no keys, deterministic, fast, testable. An optional LLM hook may exist but must be off by default and must never block startup.
- **D-003 Browser speech and TTS.** Reason: no keys, zero setup. Consequence: Chrome recommended; may need network; voices vary. Fallbacks: typed input, sample buttons, on-screen text.
- **D-004 SQLite for server records.** Reason: zero setup in Docker.
- **D-005 Schema-driven fields.** Field definitions, ranges, lexicons and rules live in data files so the engine can be adapted (for example to teacher registers or shop ledgers) without code changes. Do not build a generic framework beyond this.
- **D-006 Read-back cap of 4 per visit.** Reason: keeps the loop fast; prioritise by risk.
- **D-007 Danger rules are data, flagged unreviewed.** Reason: clinical safety; alerts say "consider referral as per protocol" and never diagnose.

## 6. Optional stretch (off by default, never required)
Docker profile `asr` running faster-whisper behind `POST /api/transcribe`, so the app is not tied to Chrome's speech engine. Requires a model download; must never be in the default compose path.

## 7. Repository layout
```
asha-voice/
  docker-compose.yml  README.md  LICENSE  .env.example  .gitignore  .dockerignore
  backend/
    Dockerfile  requirements.txt
    app/ main.py  config.py  schemas.py
         api/ (extract.py answer.py records.py metrics.py health.py)
         nlp/ (normalizer.py numbers.py lexicon.py extractor.py)
         engine/ (confidence.py rules.py planner.py answer.py)
         rules/ (plausibility.json danger_rules.json)
         data/ (hindi_numbers.json symptoms.json visit_types.json villages.json names.json)
         storage.py
    eval/ (build_dataset.py perturb.py run.py report.py data/)
    tests/ (unit, api, eval; fixtures/real_chrome_transcripts.json)
  frontend/
    Dockerfile  nginx.conf  package.json  package-lock.json  index.html
    src/ main.tsx App.tsx screens/ hooks/ state/ api/ storage/ components/ i18n/ styles/ sw.ts
  docs/ context/ CONTRACT.md ARCHITECTURE.md EVAL_RESULTS.md DEMO_SCRIPT.md DECISIONS.md QUESTIONS.md HUMAN_TASKS.md
        PHASE_n_REPORT.md FINAL_REPORT.md TASKS.md
  scripts/ clean_start_test.sh
```
