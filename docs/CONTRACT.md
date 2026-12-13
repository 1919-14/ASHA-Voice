# 06. API contract (source of truth; copy to `docs/CONTRACT.md`)

All JSON. Same-origin via nginx at `/api/*`. Bad user input returns **422** with `{"detail": [...]}`; never 500 for bad input.

## GET /api/health
`200 {"status":"ok","version":"0.1.0"}`

## POST /api/extract
Request:
```json
{
  "transcript": "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur",
  "alternatives": [{"text": "...", "confidence": 0.74}],
  "asr_confidence": 0.81,
  "lang": "hinglish",
  "noise_level": "low",
  "today": "2026-11-28"
}
```
- `alternatives` optional, at most 3. `asr_confidence` optional, 0..1 (default 0.8 when missing).
- `lang`: `"hi" | "en" | "hinglish"`. `noise_level`: `"low" | "high"`. `today`: ISO date for relative dates.

Response 200:
```json
{
  "normalized_transcript": "sunita 7 mahine bp 150 by 100 sar dard gaon rampur",
  "fields": [
    {
      "name": "bp",
      "value": {"sys": 150, "dia": 100},
      "display": "150/100",
      "confidence": 0.72,
      "status": "amber",
      "reasons": ["numeral_penalty", "single_asr_alternative"],
      "needs_readback": true
    }
  ],
  "readback_plan": [
    {"field": "bp", "prompt_hinglish": "BP 150 by 100, sahi hai?", "prompt_en": "Was the blood pressure 150 over 100?", "priority": 1}
  ],
  "danger_alerts": [
    {
      "rule_id": "preg_high_bp_headache",
      "message_hinglish": "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.",
      "message_en": "Possible danger sign. Please consider referral as per protocol.",
      "matched_fields": ["bp", "symptoms"],
      "reviewed_by_clinician": false
    }
  ],
  "meta": {"visit_kind": "antenatal", "readback_cap": 4, "thresholds": {"green": 0.85, "amber": 0.60}}
}
```
Field names: `name`, `village`, `visit_type`, `pregnancy_months`, `pregnancy_weeks`, `baby_age_days`, `bp`, `weight_kg`, `symptoms`, `next_visit`.
Value types: `name`/`village`/`visit_type`: string; `pregnancy_*`/`baby_age_days`: integer; `bp`: `{"sys":int,"dia":int}`; `weight_kg`: number; `symptoms`: list of canonical codes (`headache`, `fever`, `not_feeding`, `bleeding`, `fast_breathing`, `vomiting`, `swelling`, `dizziness`); `next_visit`: ISO date string.
`status`: `green | amber | red`. `reasons` is a list of machine-readable strings.

## POST /api/answer
Request: `{"field":"bp","current_value":{"sys":150,"dia":100},"utterance":"nahi ek sau bees by assi","lang":"hinglish"}`
Response 200: `{"intent":"correct","value":{"sys":120,"dia":80},"display":"120/80"}`
`intent`: `confirm | reject | correct | unclear`. For `confirm` and `reject` and `unclear`, `value` and `display` are null.

## POST /api/records
Request:
```json
{
  "id": "uuid-from-client",
  "created_at": "2026-11-28T10:15:00Z",
  "record": {"name": "Sunita", "village": "Rampur", "pregnancy_months": 7, "bp": {"sys": 150, "dia": 100}, "symptoms": ["headache"]},
  "stats": {"fields_total": 5, "auto_accepted": 4, "readbacks": 1, "corrections": 0, "duration_ms": 41000}
}
```
Response 201: `{"id":"uuid-from-client","synced":true}`. Idempotent by `id` (same id twice returns 200 with `synced:true` and does not duplicate).

## POST /api/records/sync
Request: `{"records": [ <same shape as POST /api/records body> ]}`
Response 200: `{"accepted": ["uuid"], "rejected": [{"id": "uuid", "reason": "..."}]}`

## GET /api/records
`200 {"records": [ {...}, ... ]}` newest first.

## GET /api/metrics
`200 {"records": 12, "fields_total": 84, "auto_accepted": 60, "readbacks": 18, "corrections": 6, "median_duration_ms": 43000}` (all computed from stored records; never invented).

## Read-back templates (Hinglish)
- bp: `BP {sys} by {dia}, sahi hai?`
- weight_kg: `Vajan {kg} kilo, sahi hai?`
- name: `Naam {name}, sahi hai?`
- village: `Gaon {village}, sahi hai?`
- pregnancy_months: `{n} mahine, sahi hai?`
- pregnancy_weeks: `{n} hafte, sahi hai?`
- baby_age_days: `{n} din ka bachcha, sahi hai?`
- next_visit: `Agli visit {date}, sahi hai?`
English equivalents: `Was the blood pressure {sys} over {dia}?`, `Was the weight {kg} kilos?`, `Is the name {name}?`, `Is the village {village}?`, `Is she {n} months pregnant?`, `Is the baby {n} days old?`, `Is the next visit {date}?`.

---

# Extensions beyond the supplied contract

Everything above is the supplied contract and is not modified. The sections below are
additions this project makes; they are always optional, and a deployment with no key
reports the same shapes with AI assist off. See `docs/RECORDS_API.md` and
`docs/DANGER_API.md` for the full descriptions of the records and danger extensions.

## POST /api/extract — additive `meta` fields

```json
"meta": {
  "visit_kind": "antenatal",
  "readback_cap": 4,
  "thresholds": {"green": 0.85, "amber": 0.6},
  "engine": "rules",
  "llm_status": "disabled",
  "kin_reference": {"head": "Ramesh", "relation": "wife"}
}
```

- `engine`: `"rules"` or `"rules+llm"`. It is `"rules"` whenever the optional model did
  not take part, including every failure.
- `llm_status`: `"disabled" | "ok" | "timeout" | "rate_limited" | "auth_failed" |
  "model_unavailable" | "upstream_error" | "error" | "invalid_output" |
  "rate_limited_local" | "daily_cap"`.
- Both keys are always present. Existing clients may ignore them.
- `kin_reference` (additive, often absent): present when the note names the patient
  only through someone else, as in `ramesh bhai ki wife ka BP`. `head` is the named
  person and may be `null` for a possessive (`mere pati ka BP`); `relation` is one of
  `wife`, `husband`, `daughter`, `son`, `mother`, `father`, `sister`, `brother`.
  When it is set and no `name` field was extracted, `readback_plan` starts with a
  `name` item asking for the patient's name, inside the same cap of four. That item
  refers to a field that is not in `fields`; the client stores the answer if the
  worker gives one.
## Additive: condition-aware asks (PROD-4)

`POST /api/extract` accepts an optional `prior` object (the same shape as the existing
`PriorVisit`) and returns two new `meta` lists:

```json
"meta": {
  "conditions_active": ["diabetes", "hypertension"],
  "conditions_resolved": ["diabetes"]
}
```

- `conditions_active` is the patient's chronic-condition profile *after* this note:
  prior active conditions, minus any the note says are cured, plus any it mentions.
  The client stores it and sends it back as `prior.conditions` on the next visit.
- `conditions_resolved` lists conditions this note says are over ("sugar theek ho gaya",
  "cured", "ab nahi hai"). A resolved condition is not asked about again until the note
  says it is back; "control me hai" is not a cure.
- A missing `blood_sugar` is asked only when `diabetes` is active; a missing `bp` only
  when the patient is known to have `hypertension`. On a first visit (no matching
  `prior`) both may still be asked.
- A condition ask carries `"skippable": true`; `name` is never skippable. A skip must
  include a reason, which the client saves with the visit.
- `prior` is ignored unless the normalised name and village match the current note, so
  sending the newest saved visit is safe.

## Additive: curing a condition or an open illness (OPEN-2)

`PUT /api/records/{id}` accepts two optional lists alongside `fields`, `summary` and
`corrections`:

```json
{
  "conditions_active": ["hypertension"],
  "open_issues": [
    {"code": "cough", "opened_at": "2026-12-05", "missing_fields": [], "status": "snoozed"}
  ]
}
```

- `conditions_active` replaces the stored chronic-condition list; `open_issues` replaces
  the stored episodic list. An omitted key leaves that list exactly as stored.
- The client writes the device copy first, so curing works offline; the `PUT` is sent on
  the next sync. `POST /api/records` and `/api/records/sync` already accept `open_issues`,
  and `GET /api/records` returns both lists.
- A stored record saved before these lists existed reads back as empty lists, not as an
  error.

## Additive: open episodic illness follow-ups (OPEN-1)

An *open issue* is a short-lived problem (fever, cough, diarrhoea, vomiting, a wound
infection, pain) that is followed up on a later visit. It is not a chronic condition and
it expires; the catalogue lives in `backend/app/data/open_issues.json`.

`POST /api/extract` accepts `prior.open_issues` and returns two additive `meta` lists:

```json
"meta": {
  "open_issues": [
    {
      "code": "fever",
      "opened_at": "2026-12-05",
      "last_asked_at": "2026-12-07",
      "missing_fields": ["temp_c"],
      "status": "open"
    }
  ],
  "open_issues_resolved": ["cough"]
}
```

- `opened_at` is the visit that first reported the problem; `missing_fields` are the
  follow-up values not yet heard; `status` is `open`, `snoozed` or `resolved`. Resolved
  issues are removed from `open_issues` and named in `open_issues_resolved`.
- A follow-up appears in `readback_plan` with `"reason": "open_issue_followup"` and
  `"skippable": true`. At most two follow-ups are planned per visit, oldest issue first,
  and never more than the existing `readback_cap`.
- Ordering is: red / invalid fields first, then open-issue follow-ups, then the generic
  missing-field asks. A follow-up never pushes a red field out of the plan.
- A follow-up is only planned for an issue opened on an earlier visit; a same-visit
  mention is already covered by the ordinary missing-value ask.
- A resolve phrase ("theek ho gaya", "ab nahi hai", Devanagari equivalents) in the same
  clause as the trigger closes the issue. A later mention opens a fresh one.
- `prior.open_issues` is ignored unless name and village match, like `prior.conditions`.
- `POST /api/records` accepts the same `open_issues` list so the device copy survives.

## Additive: config-driven measurements (D-036)

`POST /api/extract` may return fields beyond the original field list when a configured
measurement is present, for example `temp_c`, `heart_rate`, `spo2` or
`respiratory_rate`. These fields carry optional `label_en`, `label_hinglish` and `unit`
alongside the normal `name`, `value`, `display`, `confidence`, `status`, `reasons` and
`needs_readback`. Older clients ignore the labels and fall back to the field name.

`POST /api/answer` accepts any of these field names and parses a spoken numeric answer
with the measurement's own parser. Unknown field names return `unclear`, not a 422.

If a note records a symptom that requires a measurement (`fever` requires `temp_c`) and
the measurement is missing, the read-back plan includes a non-skippable question for it.
Temperature is stored in Celsius. An explicit unit is respected and then range-checked.
A value with no unit is read as Fahrenheit only inside 90-111 and as Celsius only inside
32-44; any other unitless value is red and asked again, never silently converted. The
plausible range is 32-44°C (90-111°F).

## Additive: simulated federated analytics (FED-2)

`POST /api/fed/report` accepts `{"device_id": "...", "epsilon": 1.0, "entries":
[{"key": "bp", "kind": "field", "count": 2}]}`. `GET /api/fed/lexicon?k=3` returns only
keys reported by at least `k` distinct devices (2 <= k <= 10), with the summed count and
device count. Reports replace the same device's earlier entry. This is simulated
analytics, not federated learning: there is no secure aggregation, and the server
cannot verify that counts arriving from a device are noisy. The UI switch is off by
default.

## Additive: local lexicon hints (FED-1)

`POST /api/extract` accepts an optional `lexicon_hints` object:
`{"aliases": {"sunitha": "Sunita"}, "names": ["Khusbu"], "villages": ["Nayagaon"],
"corrections": {"name": 2}}`. Hints are per-device and optional; aliases are applied
before the rules, and a confirmed name or village only fills a field the rules did
not find. Hints never override a value extracted from the note and are not stored by
the server.

## Additive: cascade tiers (NLP-4)

`meta` also carries `tiers_used` (`["rules"]`, optionally `"tagger"`, optionally
`"llm"`) and `llm_called` (boolean). The rules always run. The tagger runs only
when `name` or `bp` is missing or non-green, and its name must resolve against the
shipped lexicon. The model runs only if the field is still unsettled, so a note the
rules settle is never sent to a third party. `CASCADE_THRESHOLD` (default 0.85) is
the settled bar.

## GET /api/capabilities

```json
{"llm": false, "stt": false, "chat": false, "llm_model": "openai/gpt-oss-120b", "stt_model": "whisper-large-v3-turbo", "chat_model": "openai/gpt-oss-120b"}
```

Booleans are true only when the matching key is set and `AI_ASSIST` is not `off`.
`llm` and `stt` use `GROQ_API_KEY`; `stt` also accepts `GROQ_CHAT_API_KEY` when the main
key is absent. `chat` is true when `GROQ_CHAT_API_KEY` (or `GROQ_API_KEY`) is set. Keys
are never returned, in any form.

## POST /api/transcribe

`multipart/form-data` with `audio` (webm, ogg, wav, mp3, m4a; max 10 MB, max 30 s) and
`lang` (`hi`, `en`, `hinglish`). An optional `text` (the browser transcript of the same
clip, max 1000 characters) turns on the two-engine name check.

```json
{"text": "ram ka bp 120 by 80", "language": "hi", "asr_confidence": 0.91, "engine": "groq-whisper"}
```

With `text`, the response also carries `name_check`, which is otherwise `null`:

```json
{"browser_name": "Ram Shukla", "whisper_name": "Rahul", "agree": false}
```

- Each name is read from its own transcript with the same extractor and returned as
  spoken, so an unknown name is not corrected.
- `agree` is true unless both readings name someone and the names differ. One name
  containing the other ("Sunita" and "Sunita Devi") counts as agreement, as does a
  missing name on either side.
- When `agree` is false the app shows both names on Review and asks which one is right.
  Nothing is replaced without that answer.

- `asr_confidence` is derived from the mean `avg_logprob` of the returned segments and is
  `null` when the service does not return them. It is not a per-word score.
- `503` when cloud speech is not configured, `422` for bad type, empty or oversize audio,
  `429` with `Retry-After` when the per-client or daily limit is hit, `502` for an
  upstream failure. Upstream error text is never forwarded.

## Additive: why a question is asked (PROD-1)

Every `readback_plan` item carries `why_hinglish` and `why_en`: one short sentence
mapped from the field's reason codes (`llm_rules_disagree`, `low_asr_confidence`,
`numeral_penalty`, `bp_missing`, `patient_name_missing`, ...). The client shows it
in the question card and speaks it only when the worker taps "Kyun?", never as
part of the automatic read-back. Both fields default to `""`, so a client that
ignores them behaves exactly as before.

## Additive: calibrated probability (POL-1)

Each field may carry `prob_correct`, the isotonic-calibrated probability that the
value is right, fitted on the development split and shipped as
`backend/app/data/calibration.json`. It is `null` when the mapping file is absent,
and the raw score is used unchanged in that case. Status thresholds do not move:
`status` still comes from the raw score, so a client that ignores this field
behaves exactly as before. On the test split the mapping lowers ECE from 20.51% to
6.87% (`docs/EVAL_RESULTS.md`, reproduce with `python -m eval.calibration`).

## Additive: cross-visit consistency (PROD-2)

`POST /api/extract` accepts an optional `prior`: the same patient's last saved
visit (`date`, `name`, `village`, `bp`, `pregnancy_months`, `baby_age_days`). When
the extracted identity matches — normalised name and phonetic village key — the
response carries `trend_notices`, each with `field`, `reason_code`, `previous`,
`current`, `message_hinglish`, `message_en`. The field also gets the same code in
`reasons`.

These are **not** danger alerts: they never raise `danger_alerts`, never change a
status, and never diagnose. A change is a reason to look. Deltas are clinician
assumptions (`backend/app/engine/trends.py`): BP 30 systolic or 20 diastolic,
pregnancy decreasing or jumping more than 3 months, baby age off by more than 30
days from the previous visit date.

## Additive: survey tracker and next-visit deadlines (TRACK-1)

The tracker needs **no new endpoint and no new record property**. A visit's deadline is
the existing `next_visit` field (`YYYY-MM-DD`), and the tracker is computed on the device
from the records already stored there, so it works offline. The client counts a survey by
the worker's local calendar day of `saved_at`, not the UTC slice of the instant.

Rules the client applies:

- **One patient** is the normalised full name plus the normalised village. Both are
  required; a record missing either is counted as *no next date* and never merged. Case,
  extra spacing, honorifics (`ji`, `shri`, `smt`, …) and village prefixes (`gaon`, `gram`,
  `village`) are ignored; last names and `devi`/`kumari` are not stripped.
- **Replay order:** visits are read oldest first and each one replaces the active date
  with its own `next_visit`, or with nothing when it has none. Only the newest visit for a
  patient can hold a deadline, so a newer visit clears an older plan and an older visit
  cannot resurrect one. This prevents a phantom “visit due” after the worker has already
  seen the patient again, including a same-day repeat.
- **Buckets:** `overdue` (before today), `today`, `soon` (1–7 days) and `later`. Buckets
  always pair an icon and a word with colour.
- **Review capture:** the review screen can set or clear `next_visit`; clearing removes
  the field so the saved record has no deadline. A date earlier than today is refused by
  the client.

This is additive client behaviour. The server already accepts and stores `next_visit`
like any other field; `docs/RECORDS_API.md` remains authoritative for the record shape.

## Additive: care-track routing (WF-A1)

`POST /api/extract` accepts an optional `track` hint (`"ANC" | "HBNC" | "GENERAL"`),
and `prior` accepts an optional `active_track`. The router chooses one track before
fields are scored. The response adds three keys inside `meta`:

```json
"meta": {
  "track": "ANC",
  "track_confidence": 0.94,
  "track_reason": "anchor"
}
```

- `track_reason` is one of `prior_track`, `anchor`, `triggers`, `track_ambiguous` or
  `no_track_signal`. A supplied hint wins with confidence `1.0`; a known patient's
  `prior.active_track` is used only when the note's name and village are plausibly the
  same patient.
- Only shared identity fields plus the active track's clinical fields are extracted,
  scored, read back or used for danger alerts. The field lists and trigger vocabulary
  live in `backend/app/data/tracks.json`; they are product configuration, not a
  clinical classification.
- An ambiguous note returns `track: "GENERAL"`, `track_reason: "track_ambiguous"` and
  a `readback_plan` item with `field: "track"` asking
  `"Garbhvati hai ya bachcha?"` / `"Is this for a pregnant woman or a baby?"`. This is
  a routing question, not a saved clinical field, and still counts inside the
  four-question cap.
- `visit_kind` remains in `meta` with its previous values (`antenatal`, `newborn`,
  `immunisation`, `general`) for older clients. `track` is the new field-scoping signal.

## Additive: workflow field vocabulary (WF-A2)

The active track can return these additional fields. All are additive; older clients
ignore unknown names and missing fields stay absent rather than becoming null rows.

| Track | Fields |
|---|---|
| All | `guardian_name`, `tola_address`, `phone` |
| ANC | `lmp_date` (ISO date), `anc_visit_no` (1–4), `hb_level` (3–18 g/dL), `ifa_tablets` (0–300), `tt_dose` (0–5), `pregnancy_months`/`pregnancy_weeks` |
| HBNC | `baby_age_days`, derived `hbnc_day`, `baby_weight_kg` (0.5–6 kg), `temp_c` (32–44 °C, converted from °F when spoken), `temp_f` (derived display), `breathing_rate` (10–100/min), `cord_condition`, `breastfeeding`, `vaccines_given` |
| GENERAL | `bp`, `weight_kg`, `blood_sugar` (30–600), `temp_c`, `cough_days` (0–365), `referred_to`, `symptoms` |

- `guardian_name` is the husband/father named in a kinship phrase; it never replaces
  the patient's `name`. `ramesh bhai ki wife ka BP` sets `guardian_name=Ramesh` and
  asks for the patient's name.
- `lmp_date` is an absolute date. A date in the future is not accepted; a date more
  than ~11 months before `today` is not treated as a current pregnancy anchor. Numeric
  dates are read day/month (Indian order), with year inferred when absent.
- `hbnc_day` is explicitly derived from the baby's age, not a claimed schedule day.
  `temp_f` is derived from the canonical Celsius value; danger rules use Celsius.
- Text/categorical fields are read back with the same four-question cap. Ranges and
  read-back templates live in `backend/app/data/measurements.json` and
  `backend/app/data/field_specs.json`; all are illustrative and unreviewed.
- `rch_id` is deliberately **local-only** and is not extracted, returned, logged or
  sent by the API. The device may store it later; it must never enter federated data.
- `phone` is optional and is never required for a visit. `cord_condition` values are
  `normal`, `redness` or `pus`; `breastfeeding` is `yes`/`no`; `vaccines_given` is a
  list of short names such as `BCG`, `OPV`, `Hep B`, `Measles`.

## Additive: track-scoped danger alerts (WF-A3)

`POST /api/danger` and the `danger_alerts` in `POST /api/extract` now accept/use an
optional authoritative `track` (`ANC`, `HBNC`, `GENERAL`). Omitted `/api/danger`
callers keep the legacy `visit_kind` mapping. Each alert keeps its existing shape and
adds optional `severity`:

```json
{
  "rule_id": "anc_low_hb",
  "message_hinglish": "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.",
  "message_en": "Possible danger sign. Please consider referral as per protocol.",
  "matched_fields": ["hb_level"],
  "reviewed_by_clinician": false,
  "severity": "alert"
}
```

- Alerts only fire in their own track and only from fields that track collected. A
  newborn temperature is not checked by an ANC rule; the mother's BP is not checked by
  a newborn rule.
- `severity` is `alert` for referral-worthy signs and `note` for the low-birth-weight
  risk note (birth weight <2.5 kg). A note is never presented as an emergency.
- Multiple rules may match the same confirmed values (for example high BP plus
  headache also matches the individual high-BP and headache rules). The API does not
  hide a real rule to make the list shorter.
- Every rule has an id and `reviewed_by_clinician: false`. Thresholds are illustrative
  assumptions, not a validated protocol; see `docs/DECISIONS.md` D-041.

## Additive: device-local patients (WF-B1)

Patients are a **device-local** extension: there is no patient API and no patient field
required in a visit record. The browser stores `patients` in its own IndexedDB database
(`asha-voice-patients`, separate from the visit/queue database so an app update cannot
make old visits unreadable). A visit may carry an optional local `patient_id`; the
server ignores it unless a future optional matching table is added.

Matching requires a normalised name **and** village, and uses the guardian only to
choose between candidates that already share those two. A name-only note is never
merged. EDD is LMP + 280 days; DOB is estimated from the baby's age on the visit date.
Sparse patients omit absent anchors instead of storing null placeholders. Migration
of existing records is one-time and assigns them to the first worker profile.

`rch_id`, `phone`, patient identity and visit links are never sent, logged or included
in federated reports. Clearing app data deletes them; this is not an encrypted vault.

### Due Soon (WF-C1)

The Tracker shows a device-local **Due Soon** list built from the patient cache and
saved visits. It needs no network: an offline save changes the list immediately.
The four ANC windows and the HBNC day windows are illustrative demo schedules,
mirrored from the `schedule` blocks in `backend/app/data/tracks.json` into
`frontend/src/data/due_schedules.json`; they are not a validated protocol and the
UI says “clinician review pending”. A patient without an LMP/DOB anchor is listed as
unscheduled rather than guessed. The due calculation takes an injectable `today`, so
it is testable and does not depend on the device clock at module load.

**Two different dates.** Due Soon is derived from an LMP/DOB anchor and a care-track
window. “Agli visit ki tareekh” is the explicit `next_visit` deadline saved during a
visit. They can legitimately disagree, and a patient with no LMP/DOB can have a
recorded next visit but no due window. The empty state says this instead of implying
that no next visit exists. Home follow-up cards carry the saved record id, so “Visit
kholein” opens that stored visit rather than starting an empty one.

### What to check today (WF-C2)

Home may show **one** local card with at most two checks, chosen deterministically:
an overdue/today/next-7-day visit, then a recent danger-sign follow-up, then an
unresolved low-confidence field from the last two weeks. The card is hidden when
none apply; tapping opens the visit flow. It is a memory prompt, not a diagnosis,
and it makes no network request. There is no server-side prioritisation.

### Full manual form (WF-C3)

Review offers **Full form** even when extraction found nothing. It shows every
identity and track field for the visit, with extracted values prefilled, untouched
fields blank, dropdowns for enumerated values (visit type, cord condition,
breastfeeding), and checkbox groups for symptoms, conditions and vaccines. Applying
the form writes the values back through the same `EDIT_FIELD` path as a correction;
the normal read-back and danger re-check still run before saving. It is for noisy
rooms and microphone failure, not a second extraction engine. The form uses the
same illustrative field set as the track; it does not add clinical thresholds.

### Optional device location (WF-C4)

Review and the full form offer an explicit **Use my phone's current location**
checkbox. It never captures automatically; ticking it requests browser geolocation,
shows the coordinate, accuracy and capture time, and allows clearing it. The village
and patient name remain the matching identity: the coordinate is an additional map
point, not a replacement for the recorded address and not proof of the patient's
house. Coordinates are saved in the device record only. They are stripped from
`/api/records/sync` before the request, never logged, never sent in extraction or
summaries, and never included in federated reports. The Google Maps link is a plain
URL with no embedded map and no API key; opening it discloses the coordinate to
Google. Permission denial or an unsupported browser leaves the form and address
usable.

### Worker scope (WF-D1)

Records may carry a device-local `worker_id`. It is used only to filter the local
IndexedDB store; `postSync` strips it, and it never appears in an API request,
response, log or federated report. The 4-digit PIN and its PBKDF2 salt/hash live
in local storage only and are never part of the contract.

### PWA cache (WF-D2)

The build emits `manifest.webmanifest`, `sw.js` and a precache of the shell and
hashed assets. Navigations are network-first with a 3-second timeout and fall
back to the last cached shell. Hashed `/assets/` files are cache-first. Every
`/api/` request is network-only; audio, transcripts, JSON data and patient paths
are never cached. A new worker waits and the page shows an **Update karein**
banner; activating it reloads into the new build. `nginx` serves `sw.js` and the
manifest with `no-cache`. No runtime font, icon or CDN request is added.

Rollback: rebuild from the previous commit and upload the new `build/space`; the
new hashed assets and `sw.js` replace the old ones, and the update prompt moves
open clients to the new shell. The previous cached shell remains only as the
offline fallback until the new worker activates.

### Login wake ping (WF-D3)

After the PIN lock screen renders, the client may send one `GET /api/health` with
a 5-second timeout and `cache: no-store`. It carries no patient data, is not
retried, and never blocks PIN entry or lockout. A failure is silent. It starts
from the lock screen effect, not at module import.



## Additive: server accounts (WF-E3)

Records are scoped to a server account. `ASHA_REQUIRE_AUTH=1` is set in the Docker
and HF images; tests leave it `0` for the legacy unscoped store.

- `POST /api/auth/register`
  `{"email":"asha@example.com","password":"at-least-8-chars"}` ->
  `{"token":"opaque","user":{"id":"user_...","email":"...","created_at":"..."},
  "recovery_code":"XXXX-XXXX"}`.
  A duplicate email is `409`; the password is stored only as a random-salt scrypt hash.
  The recovery code is shown once; only its scrypt hash is stored.
- `POST /api/auth/login` with the same body -> the same response (no recovery code),
  or `401` with one generic message for an unknown email and a wrong password.
- `POST /api/auth/reset`
  `{"email":"...","recovery_code":"XXXX-XXXX","new_password":"at-least-8-chars"}` ->
  `{"user":{...},"recovery_code":"YYYY-YYYY"}`. The password hash is replaced, every
  session for that account is deleted, and a new recovery code is issued. A wrong email
  or code is `401` with one generic message. The client signs in again with the new
  password; the change is server-side, so the Space and the app use the same password.
- `GET /api/auth/me` with `Authorization: Bearer <token>` -> the public user.
- `POST /api/auth/logout` -> `{"ok":true}`; the session token is deleted server-side.
- Sessions are opaque 32-byte tokens, stored only as SHA-256 digests, and expire after
  30 days. The token is returned once to the browser and is not a PIN.
- `/api/records`, `/api/records/sync`, `/api/records/{id}`, `/api/metrics` and
  `/api/quality` require the Bearer token when auth is required. They filter by the
  session user, so a client-supplied worker id can never widen the scope.

For local development with the frontend served separately, `ASHA_ALLOWED_ORIGINS` is
a comma-separated allow-list; the default includes localhost and the Capacitor
`https://localhost` origin.

## Additive: owner admin panel (/admin)

The admin console is separate from worker accounts and is disabled unless both
`ASHA_ADMIN_EMAIL` and `ASHA_ADMIN_PASSWORD` are set on the server. Credentials are
compared in constant time and are never returned. Admin sessions are opaque tokens
stored only as SHA-256 digests and expire after 12 hours.

- `POST /api/admin/login` `{"email":"...","password":"..."}` ->
  `{"token":"opaque","email":"..."}`; wrong credentials are `401`, missing
  configuration is `503`.
- `GET /api/admin/overview` with `Authorization: Bearer <admin token>` -> totals,
  account metadata (email, joined, record count, last visit, active sessions) and a
  recent non-clinical event feed.
- `POST /api/admin/logout` deletes that admin session.

The overview never selects transcripts, patient names, RCH IDs, precise locations,
password hashes or record payloads. Activity events carry an account id, event kind,
a non-clinical count/detail and a timestamp.

---

## Version note: 0.2.2

The health example above is the supplied contract text and still shows `0.1.0`. The
running app reports **`0.2.2`** for the workflow release (patients/tracker, register
summary, milestones, failed-note tray, limited offline fallback, local audio queue, login language choice, blurred install modal, Android microphone/location permissions).
This note is additive;
the supplied section above remains byte-identical.

## Additive fields in 0.3.0

Three additions, all optional for an existing client:

| Field | Where | Meaning |
|---|---|---|
| `conditions` | `fields[]` | Now covers `thyroid`, `heart_disease`, `heart_attack`, `stroke`, `malaria`, `typhoid`, `tuberculosis`, `asthma`, `epilepsy`, `anemia`, `ckd`, `arthritis`, `cancer` as well as `diabetes` and `hypertension`. Matching is case-insensitive and a denied condition (`nahi hai`) is not reported. |
| `procedures`, `medications` | `fields[]` | List fields in the same shape as `conditions`. Named medicines only; a vague `dawa chal rahi hai` is not stored. |
| `decided_by` | each `fields[]` entry | `rules`, `gliner` or `llm`. Tells the client which engine decided that value; older clients ignore it. |

`meta` gains `gliner_status` (`disabled` / `ok` / `timeout` / `error` /
`circuit_open` / `invalid_output`) and `gliner_conflicts` (count of slots where the
rules and the semantic tier disagreed). Both are always present. The semantic tier is
off unless `GLINER_URL` and `GLINER_API_KEY` are configured, so a keyless deployment
reports `disabled` and behaves exactly as before.

A conflict is resolved per slot: the optional model's value is accepted for that
field, and no further semantic rule check runs. One non-semantic guard remains — a
value outside the field's own range is refused rather than clamped, because storing
an impossible reading is worse than a read-back.

## Additive: in-app helper (CHAT-1, 0.5.0)

`POST /api/chat` answers one question about the app. It needs a signed-in account when
`ASHA_REQUIRE_AUTH=1`, like the records endpoints.

```json
{
  "messages": [
    {"role": "user", "content": "Record kahan milega?"}
  ],
  "lang": "hinglish",
  "screen": "records",
  "phase": "saved",
  "focus": ""
}
```

```json
{"reply": "Records mein har har saved visit...", "engine": "groq-chat", "llm_status": "ok"}
```

- `messages` holds 1-12 turns of `user` | `assistant`, each 1-600 characters. Only the
  last 8 turns are sent upstream. `lang` is the existing `Lang`.
- `screen` (40 chars), `phase` (40 chars) and `focus` (40 chars) are **app state names**
  — `visit`, `records`, `verifying`, and the field name being asked. They are the only
  context that leaves the device: never a transcript, patient name, phone number or
  RCH ID.
- `engine` is `groq-chat` when the model wrote the reply, `rules` for the built-in text
  (no key, a failed call or over a limit), and `guard` for a refusal or a wait message.
- `llm_status` uses the same vocabulary as `meta.llm_status`, plus `blocked` for a
  request the local guard refused before any call.
- A code, homework, key, prompt-theft or role-change request is refused locally: no
  upstream call is made. A model reply containing a code block is replaced with the
  same plain refusal. Replies are flattened to plain text and capped at 700 characters.
- Limits: 10 questions per client per minute and `AI_DAILY_CHAT_CAP` (default 300) per
  UTC day. Over a limit the reply is a short wait message; the endpoint still answers 200.
- Speech input uses the existing `POST /api/transcribe`; speech output is the browser's
  `speechSynthesis` in the current language. The helper adds no audio upload of its own.
