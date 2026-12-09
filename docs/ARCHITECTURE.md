# Architecture: how a visit becomes a confirmed record

This is the code-level walkthrough for explaining ASHA-Voice. The one-screen visual is
[`docs/figs/architecture.svg`](figs/architecture.svg); the API contract is
[`docs/CONTRACT.md`](CONTRACT.md) and the supplied specification is
[`context/04_ARCHITECTURE.md`](context/04_ARCHITECTURE.md).

The short version: **the browser captures and confirms; the API extracts, scores, plans
and checks. Rules always run. A model is optional and can never silently overwrite a
rule. A red field cannot be saved unconfirmed.**

## 1. Runtime shape

```
Browser (Chrome recommended)
  React app
    SpeechRecognition  -> microphone, final transcript + alternatives
    speechSynthesis    -> speaks read-backs
    IndexedDB          -> saved records, sync queue, local learning store
        |
        | same-origin HTTP
        v
nginx (port 8080)      -> serves the React build, proxies /api/* unchanged
        |
        v
FastAPI (port 8000)    -> normalise, extract, score, plan, safety, storage
  SQLite at /data/asha.db inside a named volume
```

Only two containers run by default. No key is required, no model is downloaded, and
`proxy_pass http://api:8000;` has no trailing slash, so `/api/...` arrives unchanged.

## 2. One visit, end to end

1. `useSpeechRecognition` collects final phrases into one transcript plus up to three
   alternatives and an utterance-level confidence. The mic stays open across pauses;
   **Done** submits.
2. `App.tsx` sends `POST /api/extract` with the transcript, alternatives, confidence,
   language, stated noise, today, the last saved visit, and optional local hints.
3. `extract_response` reranks readings, normalises, extracts candidates, scores them,
   optionally recovers a missing required field, then plans read-backs and evaluates
   danger rules. One response contains fields, plan, alerts, trends and `meta`.
4. Review shows every field. Verify asks only the planned questions. Yes/no, voice
   correction, keypad and **Kyun?** are handled by the reducer in `visitMachine.ts`.
5. After verification the client calls `POST /api/danger` again with the **confirmed**
   values, so a correction can create an alert the first pass missed.
6. The record is written to IndexedDB and queued. `POST /api/records/sync` clears the
   queue only when the server has answered for that record.

## 3. Worked example (real output)

Input, exactly as typed or transcribed:

> Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur.

`normalize()` produces:

> `sunita 7 mahine bp 150/100 headache hai gaon rampur`

What the API returns for this note at ASR confidence 0.8, noise `low`:

| Field | Value | Confidence | Status | Reasons |
|---|---|---:|---|---|
| name | Sunita | 0.93 | green | `single_asr_alternative` |
| village | Rampur | 0.93 | green | `single_asr_alternative` |
| pregnancy_months | 7 | 0.93 | green | `single_asr_alternative` |
| bp | 150/100 | **0.837** | **amber** | `single_asr_alternative`, `numeral_penalty` |
| symptoms | headache | 0.93 | green | `single_asr_alternative` |

The plan is one question: **"Was the blood pressure 150 over 100?"**. The danger rule
`preg_high_bp_headache` already matches. The explanation for the BP read-back is that
only one transcription was available, so it could not be cross-checked.

The arithmetic is deliberately visible:

```
base       = 0.35*0.8 + 0.25*1.0 + 0.20*1.0 + 0.20*1.0 = 0.93
confidence = 0.93 * 0.9 (numeral penalty) * 1.0 (plausible) = 0.837
status     = amber because 0.837 < 0.85 green bar
```

That is why sample (a) asks about BP and nothing else.

## 4. Stage 1 — Capture (`frontend`)

- `useSpeechRecognition.ts` wraps the browser recogniser. `App.tsx` keeps every final
  phrase in `heardRef`; `finishListening()` combines them with `combineCaptures()`.
  A pause does not submit half a visit.
- The browser returns a transcript, sometimes alternatives, and **one confidence for the
  utterance**. There is no per-word confidence, and no screen claims one.
- Typed input, demo samples and the optional cloud transcription path all enter the same
  reducer as `SUBMIT_TEXT` / `CLOUD_TRANSCRIPT`, so extraction has one input shape.
- The request carries `lang`, `noise_level`, `today`, `prior` (last saved visit) and
  `lexicon_hints`. Nothing else leaves the browser at this point.

## 5. Stage 2 — Understand (`backend/app/api/extract.py`, `backend/app/nlp/`)

### 5.1 Rerank the recogniser's readings (NLP-2)

`extract.py` deduplicates the transcript and alternatives, then calls
`app/nlp/ngram.py::rescore`:

```
combined = 0.45 * ASR + 0.45 * trigram-likelihood + 0.10 * domain-plausibility
```

The best-scoring text is extracted. The **losing** texts are kept and passed to the
agreement signal, so a single over-confident alternative cannot decide a field alone.
On 90 simulated cases this tied the first alternative (61.0% vs 61.0%, oracle 61.3%);
it is shipped as plumbing, not as a claimed accuracy gain.

### 5.2 Apply this device's hints (FED-1)

If `lexicon_hints` is present:

- `_replace_word()` replaces whole-word aliases (case-insensitive) **before** the rules
  see the text. A device that corrected "sunitha" to "Sunita" resolves it next time.
- `_apply_hints()` runs after extraction and only fills a field the rules did **not**
  find. It adds a strict `FieldCandidate` with the note `lexicon_hint`. A stale hint can
  never overwrite a value plainly present in the note.

### 5.3 Normalise (`app/nlp/normalizer.py`)

`normalize()` lowercases, converts Devanagari digits, strips punctuation, converts
symptom phrases to canonical codes, replaces Hindi/English number words with digits, and
normalises BP separators (`by`, `bai`, `ke upar`, `/`, `-`, `x`) to `/`. It returns the
canonical text and the list of changes. Example above: `saat` → `7`, `ek sau pachaas` →
`150`, `sar dard` → `headache`.

## 6. Stage 3 — Extract (`app/nlp/extractor.py::extract`)

`extract()` is deterministic and always runs. It calls small regex/lexicon functions and
keeps the first candidate for each field (`_add` only writes when the name is absent):

| Candidate | How it is found |
|---|---|
| village | explicit `gaon X`, residence phrases, then an exact/near lexicon match; an unknown place is kept with score 0 so it is read back |
| name | token walk with relation/object markers, then `lexicon.best_name()`; short tokens need exact/phonetic matches, longer ones use guarded fuzzy matching |
| visit type | keyword detection: newborn first, then antenatal, then immunisation |
| pregnancy months/weeks | number regexes; a month phrase in a baby context becomes `baby_age_days = months * 30` with a loose score |
| baby age | days/years regexes, with the same baby-context guard |
| BP | strict or loose pair; a diastolic-first pair (`80/140`) is swapped, marked loose and always read back |
| weight / sugar | numeric regexes |
| symptoms | symptom lexicon phrases → canonical codes |
| conditions | condition keywords, but a keyword followed by a reading is a measurement, not a diagnosis; explicit cure phrases remove a condition |
| next visit | date phrases/relative dates |
| kin reference | "Ramesh ki wife" is kept so a missing patient name can be asked as "Ramesh ki wife?" |

Each `FieldCandidate` carries `span`, `match_type` (`strict`/`loose`), `match_score`,
optional `llm_agreement` and notes. Candidates are **not** facts yet.

### 6.1 Measurements are configuration, not code

Hardcoding a branch per vital does not scale, and dropping a value because no field was
invented for it is worse. Measurements therefore live in
[`app/data/measurements.json`](../backend/app/data/measurements.json) and
[`app/nlp/measurements.py`](../backend/app/nlp/measurements.py) loads them.

Each entry supplies its English/Hinglish labels, unit, plausibility range, regex
patterns, read-back prompts and a missing-value prompt. Today the registry covers
`temp_c`, `heart_rate`, `spo2` and `respiratory_rate`; adding another is a JSON edit.
Extraction, scoring, display, planning, answer parsing and persisted labels all read the
same registry, so a new measurement does not need a new frontend field map.

Temperature is canonicalised to Celsius. An explicit unit is respected and then
range-checked. A value with no unit is read as Fahrenheit only inside 90-111 and as
Celsius only inside 32-44; anything else keeps its number and is red rather than
being silently converted. This is why “fever 120 degree” is rejected instead of
becoming a survivable `48.9°C`, and the worker is asked for the real reading.

## 7. Stage 4 — Decide (`app/engine/confidence.py`, `cascade.py`, `llm/merge.py`)

### 7.1 Score

`score_candidate()` combines what the browser actually provides:

```
base       = 0.35*ASR + 0.25*match + 0.20*agreement + 0.20*lexicon
confidence = clamp(base * numeral_penalty * (valid ? 1 : 0), 0, 1)
```

- **ASR**: utterance confidence, clamped, default 0.8 when missing.
- **match**: 1.0 for strict, 0.6 for loose.
- **agreement**: for each losing alternative, extract it and compare values. No
  alternatives means 1.0 with reason `single_asr_alternative` — "no evidence either way",
  not "every engine agreed".
- **lexicon**: match score for name/village, otherwise 1.0.
- **numeral penalty**: ×0.9 only for risk-bearing numerics (BP, weight, baby age,
  next visit, sugar). Seven months is not penalised the way 150/100 is.
- **validity**: `is_plausible()` rejects impossible values, forcing red.

Status: green at 0.85 (0.92 when noise is high, with floors for BP and next visit), amber
at 0.60, red otherwise. Calibration (`calibration.py`) maps raw confidence to
`prob_correct` with an isotonic curve, but **does not move the status thresholds**.

A value only the optional LLM produced is capped at 0.74 and floored at 0.60: it is
amber by construction, never green.

### 7.2 Cascade only when required

`cascade.unmet()` checks the required fields (`name`, `bp`): absent, not green, or below
`CASCADE_THRESHOLD` (default 0.85). Then, in order:

1. **Rules** — already ran.
2. **Tagger** — only for a missing name. Its span must resolve to a lexicon name at 0.9+
   (`cascade.tagger_candidate`); otherwise it is dropped. This is why the tagger is not a
   parallel extractor: on the 84 messy fixtures its name/village F1 is 59.5% vs 100% for
   rules.
3. **Optional LLM** — only if a required field is still unmet, inside a rate limit. A
   failure is never fatal: lower tiers stand and `meta.llm_status` says what happened.

`merge_candidates()` gives rules priority. Agreement raises confidence; disagreement
keeps the rule value and sets agreement 0, so the field is read back. If the rule match
was loose, the model's value may be displayed, but the disagreement still forces amber.
`meta.tiers_used` and `meta.llm_called` make every call auditable.

## 8. Stage 5 — Ask and check (`planner.py`, `audit.py`, `rules.py`, `trends.py`)

### 8.1 Choose questions

`plan_readbacks()` starts from **non-green fields only**, then:

- **threshold mode (default)**: sort by `RISK_ORDER` (BP before sugar before weight …
  before name/village/symptoms), then by lowest confidence; take at most **4**.
- **expected-harm mode (opt-in)**: rank by `(1 - P(correct)) * harm`, drop below
  `HARM_THRESHOLD` unless red. It measured 9.14% vs 8.84% silent error, so it is not the
  default.

Prompts are generated in Hinglish and English from the field and value, and the "why"
comes from the field's reasons (`reasons.why`). Missing name is always added; missing BP
or sugar is added only when the patient's profile/conditions make it relevant. A
condition ask can be skipped only with a reason, and that reason is saved.

The registry can also declare that a symptom requires a measurement. `fever` requires
`temp_c`: if the note says “bukhar” but gives no temperature, the plan asks
**“Temperature kitna tha?”** with the reason `measurement_missing`. That question is not
skippable. The answer is parsed by the same measurement config and added to the record,
so a fever cannot produce a fever-only entry with no temperature.

### 8.2 Audits (POL-4)

If there is spare room under the cap, `audit.choose()` samples a green field at **5%**
using a stable seed derived from the normalised text and date. The chosen field is
presented exactly like any other question, with `audit: true` so the client can count it.
The audit never pushes out a real question, and it never audits a non-green field.

### 8.3 Safety and trends

`evaluate_danger()` loads the JSON rules and returns every rule whose context and
conditions match. Every alert carries `reviewed_by_clinician: false` and wording that
assists rather than diagnoses.

`trends.notices()` compares today with the prior visit **only when the name matches and
the phonetic village key matches**. BP delta ≥30/20, pregnancy going backwards or jumping
>3 months, and baby age outside ±30 days produce quiet notices, never danger alerts.

## 9. Stage 6 — Confirm and save (`frontend/src/state/visitMachine.ts`)

The dialogue is a pure reducer; screens render `state.phase` and do not decide the next
step.

- `EXTRACT_SUCCEEDED` → `review`. `CONTINUE_REVIEW` → `verifying` if a plan exists, else
  `checking`.
- **Yes** → `confirmField()` marks the field green/resolved.
- **No** → `ask-correct`; the worker speaks or types a replacement.
- **Voice answer** → `POST /api/answer`, which returns `confirm`, `reject`, `correct` or
  `unclear`. A correction is accepted only if `is_plausible()`; an impossible value is
  treated as unclear rather than saved green. Two unclear answers open the keypad.
- **Skip** is allowed only for a skippable condition ask and requires a non-empty reason.
- **Red invariant**: `proceedAfterVerification()` finds any unresolved red field and
  opens the keypad for it instead of continuing. A red field cannot be saved unconfirmed.
- Once all questions are settled, `phase: checking` calls `POST /api/danger` with the
  confirmed values. Alerts go to the danger screen; no alerts go to saving. If that call
  fails, the extraction alerts are kept so a network problem cannot block a visit.

`buildVisitRecord()` stores the transcript, every field with status and `corrected`,
skipped asks, conditions, readback count, corrections, audit stats, alert IDs and
duration. The record goes to IndexedDB first (`pending: true`), then the sync queue.
A summary is attempted with a 3-second budget and never blocks saving.

## 10. The learning loop (FED-1)

On save, `rememberVisit()` in `frontend/src/lib/learning.ts` reads the visit's corrected
fields and updates a separate IndexedDB database (`asha-voice-learning`, memory fallback):

- every corrected field increments `corrections[field]`;
- for `name` and `village`, the confirmed value is added, and if the spoken display
  differed, `aliases[spoken] = confirmed`;
- nothing else is learned; confirmation without correction teaches nothing.

On the next extraction, `hintsFor()` sends those aliases, names, villages and counts as
`lexicon_hints`. The backend applies aliases before rules and uses confirmed words only
for missing fields. **Forget learned corrections** deletes the store. Hints are not part
of a synced record.

The simulated learning curve moves from 80.0% to 100.0% on recurred misspellings as 20
aliases accumulate; this is a seeded simulation, not a field study.

## 11. Optional sharing (FED-2)

The toggle is **off by default**. When on, `reportFor()` clips field counts at 10, adds
Laplacian noise with epsilon 1 on the device, drops zero counts, and posts
`POST /api/fed/report`. `GET /api/fed/lexicon` publishes a key only when at least 3
distinct devices reported it, summing the noisy counts. Re-reporting from the same device
replaces its earlier entry.

This is federated **analytics**, not federated learning. There is no secure aggregation,
and the server cannot verify that a device actually added noise.

The Metrics screen exposes the same boundary through a keyboard-trapped **system
transparency** dialog: what leaves the device, the `/api/fed/lexicon` aggregate
(devices, k threshold, published keys), audit sample and 95% interval, read-backs per
visit, auto-accepted rate and median record time. It shows aggregate keys only, not names,
and labels the benchmark numbers as computed from this demo's stored records, not
clinical validation. The dialog is a fixed overlay with Escape-to-close, focus restore
and a 390px layout checked by `scripts/browser_check.mjs transparency`.

## 12. Invariants worth saying out loud

1. **Rules first.** Hints and models can add or flag, never silently overwrite a rule.
2. **Red cannot pass.** Any unresolved red field opens the keypad before danger/save.
3. **Only uncertainty is asked.** Non-green fields plus at most one 5% audit; hard cap 4.
4. **No fake precision.** No per-word ASR confidence, and an uncalibrated score is never
   shown as a probability.
5. **A symptom that requires a measurement asks for it.** Fever without a temperature is
   an incomplete record, not a finished one.
6. **Optional means optional.** LLM/tagger failures leave the rule result standing.
7. **Local first.** The record is saved on the device before sync; the queue clears only
   on a server answer.
8. **Measured or labelled.** Every number in the docs is either reproduced by a script or
   explicitly marked simulated.

## 13. Code map

| Concern | Code |
|---|---|
| Capture, phrases, typed fallback | `frontend/src/hooks/useSpeechRecognition.ts`, `frontend/src/App.tsx`, `frontend/src/lib/speech.ts` |
| Request/response types, client | `frontend/src/api/types.ts`, `frontend/src/api/client.ts` |
| Reranking | `backend/app/nlp/ngram.py` |
| Normalisation, numbers, lexicon | `backend/app/nlp/normalizer.py`, `numbers.py`, `lexicon.py`, `phonetic.py` |
| Dynamic measurements | `backend/app/data/measurements.json`, `backend/app/nlp/measurements.py` |
| Extraction, candidates | `backend/app/nlp/extractor.py` |
| Confidence, status, calibration | `backend/app/engine/confidence.py`, `calibration.py`, `config.py` |
| Tagger, cascade, LLM merge | `backend/app/nlp/tagger.py`, `backend/app/engine/cascade.py`, `backend/app/llm/merge.py` |
| Planning, audits, reasons | `backend/app/engine/planner.py`, `audit.py`, `reasons.py` |
| Danger rules, plausibility, trends | `backend/app/engine/rules.py`, `trends.py`, `backend/app/rules/*.json` |
| API entry points | `backend/app/api/extract.py`, `answer.py`, `danger.py`, `quality.py`, `fed.py` |
| Dialogue and confirmation | `frontend/src/state/visitMachine.ts`, `frontend/src/screens/Review.tsx`, `Verify.tsx`, `DangerScreen.tsx` |
| Save, sync, local learning | `frontend/src/lib/storage.ts`, `db.ts`, `learning.ts`, `federated.ts` |
| Server storage/metrics | `backend/app/storage.py`, `backend/app/api/records.py`, `metrics.py` |
| Evaluation | `backend/eval/` |

## 14. A 60-second explanation for a demo

> "This is not dictation and it is not a chatbot. Dictation gives you text; this gives you
> a record the worker has checked. The rules extract the fields. Every field gets a
> confidence, and only the uncertain ones are spoken back — here, just the BP, because
> 0.837 is below the 0.85 bar. The worker confirms or corrects it by voice. If the
> corrected value now matches a danger rule, the alert fires before saving. The record is
> saved on the device even if the network is down. And the correction stays on the device:
> next time that spelling is a hint. The model is optional and can never override a rule
> or save an unconfirmed red field."

## 15. Workflow layer (finale)

**Care tracks.** `app/nlp/router.py` chooses `ANC`, `HBNC` or `GENERAL` from an explicit
prior-track hint, then a field anchor, then weighted trigger phrases. The active track
limits which clinical fields the extractor may return; identity fields are shared, so a
mother's BP never appears on a newborn HBNC record and a baby's weight never appears on
an ANC record. The bridge in `track_for_visit_kind()` keeps old `antenatal`/`newborn`
records readable. Every response carries `meta.track` and `meta.track_reason`.

**Patients and visits.** `frontend/src/lib/patients.ts` keeps a local patient store
separate from visits. A visit links to a patient only on a unique normalised name plus
village match; an ambiguous match is left unlinked rather than guessed. The first profile
migration assigns old worker records without exposing them to a second signed-in worker.
The Tracker uses the same conservative identity rule for its deadline list.

**Due Soon.** Deadlines are derived windows from LMP/DOB, not saved appointments. ANC and
HBNC windows come from the schedule data; a new saved `next_visit` is a separate source
and always wins. The visit that reaches a past deadline retires it.

**Register summary and milestones.** `frontend/src/lib/anmSummary.ts` groups device-local
patients and visits into pregnant/newborn rows. It never calls the API, shows missing
values as dashes, and emits CSV with stable columns and formula-injection escaping.
`frontend/src/lib/milestones.ts` counts calendar-month ANC, institutional delivery, HBNC
(6, or 7 after caesarean) and immunisation entries. Money is rendered only when both
`amount_inr` and `source` are present; the shipped data has neither.

**Failed notes and offline-lite.** A failed extraction writes the exact transcript to an
IndexedDB `failed` store scoped to the worker, with retry/delete in Records; that path
makes no server call. An unreachable API (network or 5xx only) may use the digit-only
`frontend/src/lib/offlineLite.ts`: six fields, all amber with `offline_lite`, all read
back. A later server response replaces those values and reasons, deduplicated by name.

**Local audio queue.** When browser recognition is unavailable or fails, `AudioQueue`
records a short clip through the existing MediaRecorder path and stores it in a separate
`asha-voice-audio` IndexedDB database, scoped to the worker. The visit store, sync queue,
logs, federated payloads and PWA precache never see the blob. Deletion removes the blob
and row. Cloud transcription is a per-clip action that requires both the existing `stt`
capability and a consent tick; without that it is manual-review only. A successful
transcription deletes the clip before extraction starts.

**PWA cache.** `vite-plugin-pwa` precaches the shell and hashed assets only. Patient
records, failed notes, audio clips and API responses are not in the service worker cache. The update banner appears when a new build is available; the worker opts in.

**Admin console.** `/admin` is a separate app shell with its own environment credentials
and session table (12-hour sessions). Its overview is metadata only: counts and recent
activity, never transcripts, names, locations or RCH IDs.

## 16. Honest limits

- The accuracy/risk numbers come from 180 scripted, track-aware utterances and simulated
  recognition noise. They are not a field study.
- BENCH-1 has a recorder and scorer but **no human recordings**, so there is no WER yet.
- The tagger is weak on hand-written messy text and is deliberately confined to the
  cascade's missing-name path.
- FED-2 is a simulation with a k threshold, not secure aggregation.
- Extraction needs the API container; **offline** normally covers saving and sync. The
  digit-only fallback is limited to six measurements, every fallback field is read back,
  and it is not full offline extraction.
- Danger rules are illustrative demo rules, not clinical guidance.
- Dynamic measurements are single-valued per visit today: “BP 140/100, then 150/90” keeps
  the first reading. Repeated/time-series readings need an explicit representation.
- Temperature unit inference is bounded: a unitless value is read as Fahrenheit only
  inside 90-111 and as Celsius only inside 32-44 (the configured range). An explicit
  unit always wins but is still range-checked, so an impossible value is red.

## 11. Semantic proposal tier (0.3.0, optional)

```
rules ─┐
       ├─→ canonicalise (one code table) ─→ per-slot diff ─→ conflict? ─→ LLM arbitration
GLiNER ┘                                                      │
                                                              └─ no conflict: rules win,
                                                                 proposal fills empty fields only
```

- The GLiNER call is started before extraction and read after scoring, so its HTTP time
  overlaps the rules instead of adding to them.
- Both sides canonicalise onto the same pattern table (`CONDITION_PATTERNS`,
  `PROCEDURE_PATTERNS`, `MEDICATION_PATTERNS`). A conflict is therefore a real
  disagreement about a slot, not a wording difference.
- A proposal only fills a field the rules left empty and the chosen track carries; it can
  never overwrite a rule value, except through arbitration.
- Arbitration calls the existing LLM path. Its answer is accepted for that slot, with a
  type/range guard, and `decided_by` records the decision.
- Every failure mode is a status, not an exception: `timeout`, `error`, `circuit_open`
  (three consecutive failures opens it for 60 s). The rules result is returned in all of
  them, which is why the visit never waits on this tier.
- Long digit runs (phone numbers, RCH-style IDs) are stripped before any text leaves the
  backend.
