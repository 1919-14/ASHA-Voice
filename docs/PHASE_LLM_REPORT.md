# AI assist and real-transcript fixes: report

**Status:** merged to `main`, keyless path unchanged. Live Space redeploy is H-21.
**Engine labels:** every number below says which engine produced it.

## What the report exposed, and what changed

| Input | Before | After (rules, no key) |
|---|---|---|
| `ram ka BP 120 by 80 aur ram kodariya me rehta hai` | only `bp` | name Ram, village Kodariya, bp 120/80, all read back |
| `ram kodariya me rehta hai` | **name=Meena** (false match) | village Kodariya, no name |
| `राम का बी पी 120 बाई 80 और राम कोदरिया में रहता है` | no fields | name राम, village कोदरिया, bp 120/80 |
| `राम का ब्लड प्रेशर 120 बाई 80 है` | no fields | bp 120/80 |
| `ram ka bp 120 80` / `120-80` / `120 x 80` / `120 bay 80` | no fields | bp 120/80 |
| `10 mahine ka bachcha hai` | `pregnancy_months=10`, high confidence | `baby_age_days=300`, amber, read back |
| `बच्चे की उम्र दस महीने है, बुखार है` | months/fever unclear | baby_age_days 300, fever |

The measured table is generated, not typed: `docs/MESSY_TRANSCRIPTS.md`
(`cd backend && python -m eval.messy`) reports **10/10** real-style cases correct under the
rules engine. Rules + LLM is shown there as **not run — no key in this environment**.

## Your sentence through the running API (rules only)

```json
{
  "fields": [
    {"name": "name", "display": "Ram", "status": "amber", "confidence": 0.63,
     "reasons": ["loose_match", "single_asr_alternative", "fuzzy_match"]},
    {"name": "village", "display": "Kodariya", "status": "amber", "confidence": 0.63,
     "reasons": ["loose_match", "single_asr_alternative", "fuzzy_match"]},
    {"name": "bp", "display": "120/80", "status": "amber", "confidence": 0.837,
     "reasons": ["single_asr_alternative", "numeral_penalty"]}
  ],
  "readback": ["bp", "name", "village"],
  "meta": {"engine": "rules", "llm_status": "disabled", "visit_kind": "general"}
}
```

Hindi, same endpoint, sent as UTF-8 JSON:

```
राम का बी पी 120 बाई 80 और राम कोदरिया में रहता है
  → name राम, village कोदरिया, bp 120/80
```

An earlier `curl` from this Windows shell showed no fields for Hindi: the shell mangled
Devanagari before it reached the server. The same sentence through a UTF-8 client works.
That was a test-harness fault, not an extractor one, and it is why the browser check reads
the rendered page instead of trusting a shell.

## Editable now (the bug you hit)

- Every Review field has **Badlein / Edit**: text input for name and village, one line for
  numbers. Confirmation has the same text box, so "Nahi" then typing works without a keypad.
- When nothing is found, the transcript is editable and **Theek karke dobara** re-extracts.
- Records can be opened, edited and saved; the summary is editable too.
- Silence now speaks: "Awaaz nahi aa rahi hai…" and a short line when nothing was read.

Verified in Chrome:

```
node scripts/browser_check.mjs edit
{"edit": {"editOpened": true, "typed": true, "card": "Ram", "showsRam": true,
          "stillShowsOldName": false}}
node scripts/browser_check.mjs samples   → all three samples, saved
node scripts/browser_check.mjs hindi     → {"leaks": [], "devanagari": true}
```

## Optional Groq assist

- `GROQ_API_KEY` only, never in the repo, image, build arg, response or log.
- LLM: `openai/gpt-oss-120b`, 6 s timeout, JSON-object mode, strict per-field parsing.
  The first choice, `llama-3.3-70b-versatile`, was shut down for free and developer
  tiers on 2026-08-16; the live Space reported `model_unavailable` until the default
  was changed. `GROQ_LLM_MODEL` overrides the default.
- Speech: `whisper-large-v3-turbo`, 15 s timeout, verbose JSON, confidence from
  `avg_logprob` or null.
- Merge: agree / disagree / model-only, with model-only capped at 0.74 and read back.
- Summaries: `POST /api/summarize`, template without a key, model with one.
- Protections before any key reaches the Space: 20 LLM and 6 STT calls per client per
  minute, daily caps 500 / 200, 10 MB audio, `AI_ASSIST=off`, generic upstream errors.

## Checks actually run

```
backend:  456 passed, 1 skipped; ruff clean
frontend: 132 passed; eslint clean; tsc --noEmit clean; production build ok
browser:  samples, hindi, edit — all pass against the built app
eval:     docs/MESSY_TRANSCRIPTS.md regenerated, 10/10 rules cases correct
```

## Not tested

- **No real Groq call.** No key exists in this environment; every provider test uses an
  httpx `MockTransport`, and `llm_status`/model IDs are assumptions checked against the
  OpenAI-compatible shape.
- **No real cloud recording.** `MediaRecorder` → `/api/transcribe` is compiled and the
  endpoint is mocked; the audio path needs a phone (H-20).
- **No Docker rebuild this round.** Docker Desktop was not running; the app was served
  from FastAPI with `ASHA_STATIC_DIR` (the Space path) for the browser checks.
- **The live Space still runs the previous build.** Redeploy is H-21.
