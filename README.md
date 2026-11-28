# ASHA-Voice

Voice-first health records for India's ASHA workers. Speak a home visit in Hindi,
English or Hinglish; the app extracts a structured record, and reads back **only the
fields it is unsure about** so they can be confirmed or corrected by voice.

> **Demo only. Not medical advice.**

Built by Team TALQ for the Scaler x Wispr Flow *India Runs on Voice* hackathon, Round 2.

## Status

Scaffold phase. This README grows with the project; sections are added as the
features land. Nothing here is claimed until it runs.

## What it does (target behaviour)

1. The worker speaks a visit note, or picks a sample utterance.
2. The backend extracts fields: name, village, visit type, pregnancy months or weeks,
   baby age in days, blood pressure, weight, symptoms, next visit.
3. Every field gets a confidence status: **green** (sure), **amber** (check), **red** (wrong?).
4. Only non-green fields are read back, at most four per visit, ordered by risk.
5. The worker confirms, corrects or rejects each one by voice, with a keypad fallback.
6. Possible danger signs raise a spoken banner that says "consider referral as per protocol".
   It assists and never diagnoses; the rules are illustrative and not clinician-reviewed.
7. The record is saved locally with an offline sync queue, and metrics are computed
   from the records actually stored.

## Why

Speech tools fail silently: a misheard number goes into the record and nobody catches
it. Confidence-gated read-back makes the system's uncertainty audible, so verification
effort goes where it is needed and nowhere else.

## Run it

```bash
docker compose up --build
```

Then open <http://localhost:8080>. No environment variables and no keys are required.

Chrome is recommended because speech recognition and speech synthesis use the
browser's built-in engines.

## Repository map

```
backend/          FastAPI: language core, confidence, rules, planner, storage
frontend/         React + TypeScript, served by nginx behind /api proxy
docs/             contract, architecture, decisions, phase reports
  context/        the specification this project is built against
scripts/          clean_start_test.sh
```

## Licence

MIT. See [LICENSE](LICENSE).
