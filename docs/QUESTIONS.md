# Open questions

Items where the specification is ambiguous or two documents disagree. For each one
the **safest assumption** is recorded and the build continues; none of these is
resolved by guessing silently.

---

## Q-001: The numeral penalty makes `pregnancy_months` amber, which breaks a Round 1 acceptance test

**Status:** implemented as the safest assumption in P2 (see `DECISIONS.md` D-017); **still needs team confirmation**, because it changes a product claim.

**The conflict.** `context/07_ENGINE_SPEC.md` applies `numeral_penalty` to any numeric
field. With the default signals (`asr_confidence` 0.8, strict match, agreement 1.0,
lexicon 1.0) the base score is 0.93; the numeral penalty multiplies it by 0.9 and gives
**0.837**, which lands in the amber band (0.60 to 0.85).

**Why that matters.** Sample (a) is
`"Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."`
It contains two numeric fields: `pregnancy_months` (7) and `bp` (150/100). Under the
spec's rule both become amber, so both get read back. But the Round 1 acceptance test
quoted in `context/01_PROJECT_CONTEXT.md` is that **only blood pressure is read back**
for this utterance. Two amber fields contradict that test.

**Options considered.**
1. Apply `numeral_penalty` to every numeric field (literal reading of the spec). Sample (a) reads back two fields. The Round 1 claim becomes false.
2. Apply `numeral_penalty` only to risk-bearing numerics: `bp`, `weight_kg`, `baby_age_days`, `next_visit`. Sample (a) gives `pregnancy_months` green at 0.93 and `bp` amber at 0.837, so exactly one read-back.
3. Raise the amber threshold so that 0.837 is green. Rejected: it would also make a genuinely doubtful BP green, which is the silent-error failure the product exists to prevent.

**Safest assumption (taken for now).** Option 2. A wrong BP or weight changes care; a
wrong "seven months" is visible in the record card and does far less harm. This keeps
the demonstrated product claim true without weakening the check on the field that
matters.

**What the code does now:** `engine/config.py` holds `RISK_BEARING_NUMERALS`, and
`tests/test_confidence.py` pins it two ways: `bp` scores 0.837 (amber) while
`pregnancy_months` scores 0.93 (green), and an end-to-end test on sample (a) asserts
that exactly one field is read back. Logged as D-017.

**Still needs team sign-off**, because option 2 narrows a rule stated in the spec. If
the team prefers the literal reading, the change is one constant and two tests.

---

## Q-002: Round 1 said "no backend required"; the target state has one

**Status:** resolved by the specification; must be stated honestly in the deck.

Round 1 described a browser-only tool. `04_ARCHITECTURE.md` D-001 moves the core to a
Python service so it can be tested and evaluated, which is the right call for this
round. The consequence is that "offline" can only mean **saving and the sync queue**,
never offline extraction.

**Assumption:** follow D-001. The README and the demo say it in one sentence rather
than letting a judge discover it.

---

## Q-003: The Hindi number lexicon has no Devanagari entries

**Status:** open, needs a Hindi speaker.

`data/hindi_numbers_seed.json` covers Romanised Hindi words and fractions (`dedh`,
`dhai`, `sava`, `sadhe`) but contains **no Devanagari digits or words**, only a note
saying they are out of scope. Chrome on Android with `hi-IN` frequently returns
Devanagari, so this is a real coverage gap, not a hypothetical one.

**Assumption:** T1.3 adds a transliteration data file covering Devanagari digits (० to ९) and the common number words, and logs every uncertain mapping. A native
speaker must review it; recorded in `HUMAN_TASKS.md`.

**Done:** `backend/app/data/devanagari.json` now exists with digits, the number
words 1 to 20, the tens, `सौ`, the four fractions, the units (`महीने`, `हफ्ते`, `दिन`,
`किलो`, `गाँव`, `बीपी`), symptom phrases and the yes/no words. Every value in it is a
plausible mapping written by someone who is not a native speaker, so it is the highest
priority item for the Hindi review in H-2. The parser accepts Devanagari digits, words
and mixed script, and a wrong entry would silently produce the wrong number rather
than failing loudly.

---

## Q-004: Milestones carry a date, not a time

**Status:** closed, informational.

The deadline is Monday 30 November 2026, 23:59 IST. The GitHub milestones API stores
`due_on` at date granularity, so all nine milestones show `2026-11-30`. The actual
cut-off time is tracked in `docs/TASKS.md` and the README, not in the milestone.

---

## Q-005: Devanagari village names are not matched to the Latin demo list

**Status:** open, worked around.

`रामपुर` is `Rampur`, but the village lexicon is Latin-only, so a Devanagari note
keeps the spoken place as an unknown value (read back) instead of resolving it to
the demo entry. Names have the same gap in reverse. Transliteration is the job of
NLP-1 (`phonetic_key`), and until it lands the fixture row for that sentence asserts
the name and BP but not the village, rather than pretending the mapping exists.

---

## Q-006: F2 delivery status

**Status:** closed for delivery. Every ticket in the finale plan is built and merged to
`finale`; the open work is measurement and human review, not missing code. These are the
same caveats the evaluation docs carry.

| Ticket | Status | What exists, and what it does not claim |
|---|---|---|
| POL-2 expected-harm planner | delivered, opt-in | Expected-harm mode is measured (9.14% vs 8.84% threshold silent error, both 2.39 read-backs). It is not the default because it did not win. |
| POL-4 randomized audits | delivered | 5% of accepted green fields are audited inside the cap; `/api/quality` reports quality with Wilson intervals. |
| NLP-2 n-gram rescoring | delivered | Trigram reranking is in the request path. It tied the first alternative (61.0% vs 61.0%, oracle 61.3%), so no accuracy gain is claimed. |
| NLP-3 perceptron tagger | delivered, cascade-only | 96.1% entity F1 on held-out synthetic text, 59.5% on messy name/village fixtures versus 100% rules; it is a recovery tier, never a parallel extractor. |
| NLP-4 cascade + cost curve | delivered | Rules → tagger → optional LLM with `tiers_used`/`llm_called`. 66.7% call rate at 0.85 in simulation; always-LLM accuracy is unmeasured without a key. |
| FED-1 local learning store | delivered | IndexedDB aliases and hints, forget action, and a simulated learning curve (80.0% → 100.0%). No field study. |
| FED-2 federated analytics | delivered, simulation only | Two endpoints, k ≥ 3 publishing and an off-by-default toggle. No secure aggregation; it is analytics, not federated learning. |
| BENCH-1 benchmark kit | delivered; measurement open | Recorder, 10-minute seeded script and scorer exist. **No human recordings exist, so no WER is reported.** |

The rule remains: if a number has not been measured, it is not in the README as a result.

---

## Q-007: Local audio queue delivered with explicit limits

**Status:** delivered; sensitivity limits recorded here.

F3 now records a short MediaRecorder clip when browser recognition is unavailable or has
failed, stores the blob in a **separate IndexedDB database** scoped to the worker, and
shows it with explicit **Delete clip** and, when a cloud key exists, **Transcribe with
cloud** actions. Transcription is never automatic: the worker must tick a per-clip consent
box first. With no key the clip is manual-review only. A successful transcription deletes
the blob before extraction starts; a failed one leaves it for retry or delete.

No audio enters the visit record, the sync queue, logs, federated payloads or the
service-worker precache. The UI states this boundary, and `AUDIO_QUEUE_ENABLED` can turn
the feature off without changing the normal browser-recognition path. The remaining human
check is H-26 on a physical phone (permission, stop, delete, optional consent).
