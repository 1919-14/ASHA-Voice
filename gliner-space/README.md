---
title: ASHA-Voice GLiNER
emoji: 🩺
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# ASHA-Voice GLiNER

Semantic proposal tier for the ASHA-Voice field extractor. It reads a visit
transcript and returns entity spans; the ASHA-Voice backend decides what to keep.

- Model: `fastino/gliner2.5-multi-v1` (multilingual, mDeBERTa-v3 base). The small
  and base GLiNER2.5 checkpoints are English-only and are not used.
- Hardware: CPU Basic (2 vCPU, 16 GB).
- This service is optional. When it is paused, cold or slow, the app still answers
  from its rules.

## Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /health` | none | status, model id, revision, whether weights are loaded |
| `POST /warm` | `X-API-Key` | one fixed inference; keeps weights resident and reports latency |
| `POST /extract` | `X-API-Key` | `{text, labels?}` -> entity spans per label |

## Limits

- 1000 characters per request, 12 labels, 8s inference budget, one worker.
- The transcript is never logged or written to disk.
- Nothing here is a diagnosis: a span means the patient said the words.

## Secrets

`GLINER_API_KEY` must be set on the Space. Optional: `GLINER_MODEL`,
`GLINER_REVISION` (pin the checkpoint), `GLINER_TIMEOUT_SECONDS`.

## Privacy

The endpoint is public and key-protected. The backend strips phone and RCH-style
digit runs before calling it, and the key is only ever held server-side.
