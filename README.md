# ASHA-Voice

Voice-first health records for India's ASHA workers. Speak a home visit in Hindi,
English or Hinglish; the app extracts a structured record, gives every field a
confidence status, and reads back **only the fields it is unsure about** so they can be
confirmed or corrected by voice.

> **Demo only. Not medical advice.**

Built by Team TALQ for the Scaler x Wispr Flow *India Runs on Voice* hackathon, Round 2.

## Status

**The whole voice loop works end to end against the real backend.** The submission build
is **1.0.0**, live at <https://vssksn-asha-voice.hf.space/>. Verified on 2026-12-13 by
driving Chrome against `docker compose up`:

| Sample | Fields extracted | Asked back | Danger sign | Saved |
|---|---|---|---|---|
| a. Sunita, BP 150/100 | 5 | BP only | yes | yes |
| b. Meena, newborn | 3 | baby age only | yes | yes |
| c. Kavita, BP 120/80 | 4 | BP and weight | no | yes |

Both a and b raise a danger alert, c does not; only the amber fields are read back, and
four is the hard cap on questions.

### Semantic tier (optional, off by default)

A second Hugging Face Space runs `fastino/gliner2.5-multi-v1` and proposes spans for
conditions, procedures, medicines and the patient name. It runs in parallel with the
rules, fills only fields the rules left empty, and a disagreement on one field is a
conflict that goes to the optional model. Measured on CPU Basic: warm p95 478 ms, peak
RSS 2.9 GB (`docs/GLINER_BENCH.md`).

**It is off unless `GLINER_URL` and `GLINER_API_KEY` are set, because on the 50-case
evaluation it did not improve accuracy and added about 437 ms per visit**
(`docs/EVAL_HISTORY.md`). The tier is kept because the next eval set contains conditions
outside the rule vocabulary, where it can show value. Until that measurement exists, no
claim is made that it improves extraction.

On the live Space both variables are set, so the tier really runs. A live check on
2026-12-13 answered in 187 ms with `meta.gliner_status: ok`. It added no field on that
visit because the rules had already found the same name and symptom, so the engine stayed
`rules+llm`. The Review chip names the tier when it does take part: **Rules + Semantic**,
or **Rules + AI + Semantic** when the model also ran.

What works right now:

- one command starts the stack: **no API keys and no external accounts**; create the app account and local PIN in the browser;
- speech in, with the browser's own recogniser, plus typed input and three samples for
  every situation where the microphone is unavailable;
- extraction into name, village, pregnancy months, blood pressure, weight, baby age,
  symptoms, known conditions, procedures and medicines, in Devanagari and romanised
  Hinglish. The condition vocabulary is not limited to sugar and BP: malaria, typhoid, TB,
  asthma, epilepsy, anaemia, kidney disease, arthritis, cancer, thyroid and heart disease
  are all read, and a procedure such as an angioplasty or a transplant is kept as part of
  the visit rather than discarded;
- a patient who introduces herself (`mera naam Sunita hai`, `मेरा नाम … है`) is named, and
  a condition she explicitly denies (`mujhe malaria nahi hai`) is not recorded;
- a confidence status per field (green / check / wrong), shown as icon, word and colour;
- the microphone stays open across pauses: every phrase is kept and the worker taps
  **Ho gaya / Done** when the thought is complete, so a mid-sentence pause never submits
  half a visit;
- a blue level meter under the ring shows the live microphone level, so the worker can
  tell a quiet room from a phone that is hearing speech;
- spoken read-back of the uncertain fields only, with yes / no / correction by voice, a
  keypad after two unclear answers, and a rule that a red field can never be saved
  unconfirmed;
- every read-back says **why** in one short Hinglish and English sentence, shown on the
  question card and spoken only when the worker taps **Kyun?**, so the prompt stays one
  question;
- a change since the same patient's last saved visit — blood pressure moving beyond the
  clinician delta, pregnancy months going backwards or jumping, a baby's age not fitting
  the previous date — is shown as a quiet notice on review, never as a danger alert;
- danger alerts on the four seeded rules, always with "assists, never diagnoses";
- records saved in the browser (IndexedDB) with an offline queue, a **Sync now** that
  really syncs, and a Records tab showing synced/pending per visit;
- a **Tracker** tab that counts the surveys saved in a chosen 7-day, 30-day, month or
  custom range, and lists whose next survey date is overdue, today, within a week or
  later, from device records alone;
- a Metrics tab whose every number is computed from the stored records, shown next to
  the server's own totals from `GET /api/metrics`;
- a device-local learning store: corrected spellings and confirmed names become hints on
  the next visit, and **Forget learned corrections** clears them;
- 5% of accepted green fields are read back as audits, with quality reported as a Wilson
  interval from `GET /api/quality` rather than one unqualified number;
- a cost-aware rules → tagger → optional-LLM cascade, with `meta.tiers_used` showing which
  tier actually ran, and a benchmark kit ready for consented real recordings;
- config-driven measurements: temperature, heart rate, SpO₂ and breathing rate are
  extracted from the note, read back and stored like any other field; adding a vital is
  a JSON entry, not a new code path;
- a fever with no temperature is treated as incomplete and asks **“Temperature kitna
  tha?”** before the record can continue;
- a **system transparency** dialog on Metrics that shows what leaves the device, the
  aggregate across reporting workers, audit confidence intervals and read-backs per
  visit — with the simulation and privacy limits stated in the panel itself;
- a **Madad / Help** tab that explains the loop in the chosen language, with numbered
  markers over real screenshots of every screen.

The evaluation harness lives in `backend/eval/`: 180 scripted, track-aware utterances, simulated
recognition errors at three noise levels, three systems side by side, thresholds tuned on
a development half and then frozen before the test half was run once. The numbers,
including where they miss the Round 1 targets, are in `docs/EVAL_RESULTS.md`:

- silent error — a wrong field never read back — **12.0%** with the gate against
  **40.5%** for plain dictation;
- **3.62** read-backs per visit, none over the cap of four;
- field accuracy **59.5% → 85.0%**;
- danger-case recall **100.0%** on 39 scripted cases, because the rules are re-run on the
  confirmed values before a visit is saved.
- ANC is the weakest track at **14.4%** silent error (HBNC 11.9%, GENERAL 9.2%); that
  table is kept visible rather than hidden in the overall average.

All of it is simulated: not a field study, not real recogniser accuracy.

### What the finale work adds

| Change | Evidence |
|---|---|
| Names and villages match the way people actually say them: phonetic key, then n-gram Dice, then fuzzy, with Devanagari resolving to the canonical demo values | 84.4% → 97.5% on 397 generated variants, 0 of 31 function words matched (`docs/NLP_RESULTS.md`, `python -m eval.nlp_variants`) |
| The confidence score is calibrated, so "0.85" is not a fake probability | ECE 20.51% → 6.87% on the test split (`docs/EVAL_RESULTS.md`, `python -m eval.calibration`) |
| The gate's risk is reported with an interval and a figure, not one number | 2.52 read-backs/visit, 17.5% residual silent error, 95% CI 15.7–19.2% (`docs/figs/risk_coverage.svg`) |
| Every read-back explains itself in one Hinglish and one English sentence, spoken only on **Kyun?** | `docs/CONTRACT.md`, D-025 |
| A change since the patient's last visit is shown as a quiet notice, never as a danger alert | `docs/CONTRACT.md`, D-027, `backend/tests/test_trends.py` |
| The one-page HOD brief is generated from the result files, so it cannot drift | `docs/HOD_BRIEF.md`, `python -m eval.hod_brief` |
| A device remembers the spellings its worker corrected and sends them as hints next time | 80.0% → 100.0% on recurred simulated misspellings as 20 aliases accumulate; local IndexedDB only (`docs/NLP_RESULTS.md`, D-033) |
| Accepted green fields are occasionally audited, so "accepted" is checked rather than assumed | 5% of accepted fields read back inside the 4-question cap; `GET /api/quality` reports Wilson intervals over audited fields (D-030) |
| The planner can weigh clinical harm, not just confidence, without changing the default | expected-harm 9.14% vs threshold 8.84% silent error, both 2.39 read-backs; opt-in via `PLANNER=expected_harm` (D-029) |
| ASR alternatives are reranked with a domain trigram model before extraction | 61.0% first choice, 61.0% rescored, 61.3% oracle on 90 simulated cases; shipped as plumbing, **no gain claimed** (D-031) |
| A small perceptron tagger is a recovery tier, not a replacement for rules | 96.1% entity F1 on held-out synthetic text, but 59.5% name/village F1 on the 84 messy fixtures vs 100% rules, so it only runs in the cascade (D-032) |
| Rules → tagger → optional model is a measured cost curve | 66.7% of simulated visits called the model at 0.85; 33.3% never left the rules; 100% name/BP accuracy; messy fixtures called it on 13.1% (D-032) |
| Measurements are data, not hardcoded branches | "sugar 250, BP 140/100, fever 120 degree" records sugar 250 and BP 140/100 and marks the temperature **red at 120** (not 48.9°C) so the worker is asked again; temperature, heart rate, SpO₂ and breathing rate come from one JSON registry (`docs/ARCHITECTURE.md`, D-036) |
| A passing illness is asked about on the next visit, then expires | fever with no temperature becomes an open issue; visit 2 asks "Pichhli visit ka bukhar kaisa hai? Temperature kitna tha?", visit 3 closes it on "theek ho gaya"; at most two follow-ups, below red fields and above generic asks (`backend/tests/test_open_issues.py`, D-038) |
| A cure is one large tap with an undo, and works offline | one chip per chronic condition and open illness, 56 px **Theek ho gaya** / **Abhi bhi hai** buttons with icon, word and colour, 10-second undo; the device copy is written first and the change syncs later (`frontend/src/components/IssueChips.test.tsx`, D-039) |
| The next survey date is a deadline the worker can see, not a field she has to remember | Tracker totals for 7/30/month/custom ranges, one deadline per name+village, overdue/today/soon/later, and a past deadline retired by the visit that reaches it; device records only (`frontend/src/lib/tracker.test.ts`, D-040) |
| Anonymous correction counts can be shared, off by default, only for 3+ reporting devices | 0% published with no sharing, 30.8–35.5% true-key coverage at epsilon 1/2/5, 100% centralised upper bound; simulation, no secure aggregation (D-034) |
| A consented real-speech benchmark can be run without building tooling | `tools/benchmark/` recorder + 10-minute script + scorer; **no human recordings or WER yet** (`docs/BENCHMARK_RESULTS.md`, D-035) |

`docs/PHASE_FINALE_REPORT.md` contains the actual output of every check, regenerated
with `bash scripts/finale_report.sh`. `docs/PHASE_OPEN_REPORT.md` records the OPEN-3,
OPEN-1 and OPEN-2 before/after checks. Work that is not finished is listed in
`docs/QUESTIONS.md` rather than claimed in this README.

### Patient-aware questions (PROD-4, OPEN-1, OPEN-2)

The visit now asks only what this patient actually has. The note "Sunita ji ko sugar aur BP hai" adds both conditions to her profile; the next visit asks for sugar only because she has diabetes, and asks for BP only because she has hypertension. Missing name is always asked. A condition the note says is cured ("sugar theek ho gaya") leaves the profile and is not asked about again until she says it is back; "sugar control me hai" is not a cure. A condition ask can be skipped only with a reason, and that reason is saved with the visit.

A passing illness is followed up separately, and expires. If a visit records "bukhar" with no temperature, the next visit for the same patient asks a patient-specific fever follow-up ("Pichhli visit ka bukhar kaisa hai? Temperature kitna tha?") instead of a generic question, and the illness is dropped once the note says "theek ho gaya" or the worker marks it cured on screen. This is an *open issue*, not a chronic condition: it never enters the condition profile, at most two are asked per visit, and re-mentioning the illness after it resolves opens a fresh one. See D-038 and `docs/CONTRACT.md`.

The review screen and the records screen show each chronic condition and each open illness as a chip, marked *Purani bimari* or *Abhi chal rahi*. A large **Theek ho gaya** button cures it and a large **Abhi bhi hai** button keeps it; every button pairs an icon, a word and a colour, has an accessible name and is at least 56 px tall. A cure can be undone for ten seconds, and the change is written to the device first, so it works with no network and is sent to the server on the next sync. See D-039.

### Survey tracker and next-visit deadlines (TRACK-1)

The **Tracker** tab answers two questions the worker otherwise has to keep in her head:
how many surveys she completed in a chosen period, and whose next survey date is close.
The period is a 7-day, 30-day, month-to-date or custom range, and both totals are computed
from the visits stored on the device, so the tab also works with no network. A visit with
no usable name or village is counted in a separate *no next date* total rather than being
guessed into someone's history.

The next date is captured on the **Review** screen as an ordinary date field. Leaving it
empty means no deadline. When the worker next saves a visit for the same person, a visit
that reaches or passes the old deadline retires it; a visit before the deadline leaves the
plan in place, and a new date always wins. That prevents a past deadline from repeating
forever while still allowing an early visit. Identity is deliberately conservative: the
normalised full name **and** village must both match, so "Sunita, Rampur" and "Sunita,
Sitapur" are two people, and a missing name or village is never merged with anyone. See
D-040 and `docs/CONTRACT.md`.

### Register summary, milestones and failed notes

The Tracker opens a **register-style summary** built only from this phone's patients and
visits: pregnant women with EDD, last BP/Hb/ANC and a high-risk flag; newborns with birth
weight, delivery place and HBNC done/due. Missing values are dashes, the print layout is
A4 landscape with repeating headers, and the CSV escapes quotes, commas and newlines and
prefixes leading `= + - @` so a spreadsheet cannot evaluate a name. It is explicitly
**not** an official RCH/NHM register. `frontend/src/lib/anmSummary.test.ts`.

The same tab shows this calendar month's **workflow milestones** for ANC visits,
institutional delivery, HBNC visits and immunisation entries, counted from stored visits.
Every amount is `null` and every source is empty in
`backend/app/data/incentives.json`; no money is rendered until a human supplies a sourced
figure, and the UI says these are not entitlements or earnings estimates.
`frontend/src/lib/milestones.test.ts`.

If extraction fails, the exact raw note stays in an IndexedDB **needs review** tray with
retry and delete. That path makes no server call. When the API is unreachable, a tiny
digit-only fallback reads BP, weight, temperature, baby age, Hb and pregnancy months,
marks every result amber with `offline_lite`, and says **Offline, limited**; the real
server result replaces it and duplicates are removed. `frontend/src/lib/offlineLite.test.ts`.

## Feature update: the visit explains itself, and remembers the last one

Two things were added after the first submission, and both are visible in the flow
rather than only in the API.

![Review screen with a change-since-last-visit notice](docs/screenshots/review-trend-1280.png)

When the note is for the same patient as the last saved visit, the review screen says
what changed — here `BP 130/85` to `150/100` — in the same quiet panel as the rest of
the record. It is deliberately **not** a danger banner: a difference between visits is a
reason to look, not a diagnosis. The check only runs when the normalised name and the
phonetic village key agree, so two different patients are never compared.

![Verify screen with a reason under the question](docs/screenshots/verify-why-1280.png)

Every read-back now carries its reason, in one short sentence, under the value it is
asking about. It is read out automatically only if the worker taps **Kyun?**: appending
the reason to every spoken prompt would turn one question into two, which is the cost
this product exists to cut. Where the browser has no speech voice the button is disabled
rather than dead, and the sentence stays on screen.

![The Kyun? button with a voice available](docs/screenshots/verify-kyun-1280.png)

The screenshots are captured from the running app in Chrome at a fixed viewport, on a
demo account; they are not mockups.

Submission material: `docs/DEMO_SCRIPT.md` (3-minute timeline), `docs/DECK_OUTLINE.md`
(the four required points), `docs/SUBMISSION_CHECKLIST.md` and `docs/FINAL_REPORT.md`.
The video, the deck PDF and the form itself are human tasks and are not claimed here.

## Evaluation

```bash
docker compose run --rm api python -m eval.run
```

Prints the tables and rewrites `docs/EVAL_RESULTS.md`; the same command twice gives the
same numbers.

### Real-speech benchmark kit (BENCH-1)

`tools/benchmark/` contains a static recording page, a seeded 100-prompt (10-minute)
script, and an offline WER/field scorer. **There are no human recordings yet**, so
`docs/BENCHMARK_RESULTS.md` reports no WER and no field accuracy. The page records via
the browser's speech recognition or accepts pasted transcripts, keeps responses in
local storage, and exports a CSV; nothing is uploaded by the page.

## Run it

```bash
docker compose up --build
```

Open <http://localhost:8080>. No environment variables or keys. The app asks you to
create an email/password account and then a local 4-digit PIN.

Chrome is recommended: speech recognition and speech synthesis use the browser's own
engines. The app also works with typed input, and every failure path keeps the sample
buttons usable.

## Live demo (optional)

<https://vssksn-asha-voice.hf.space/> runs this repo as one container on a Hugging Face
Space. It is a convenience copy, not the submission: `docker compose up --build` is still
how the project is meant to run.

Free CPU sleeps when idle, so the first load can take up to a minute. Open the direct
`*.hf.space` link (the huggingface.co wrapper puts the app in an iframe where Chrome may
block the microphone). Server-side records reset when the Space restarts; records saved
in the browser stay on the device. Full limits in `docs/LIVE_LINK.md`.

## Accounts and sync

ASHA-Voice now has real server accounts. The browser creates an email/password
account; the server stores only a random-salt scrypt hash and issues an opaque session
token. Every record, metric and quality total is filtered by that session's user id.
The 4-digit PIN is a separate lock for the shared phone and is never sent.

HF can be the sole backend. Both a local frontend and the APK can call the same HF
Space:

```bash
# local frontend, HF as the only backend
cd frontend
VITE_API_BASE=https://vssksn-asha-voice.hf.space npm run build
# or docker compose build with ASHA_API_BASE=https://vssksn-asha-voice.hf.space
```

The PWA keeps a local IndexedDB cache. Signed-in and offline, it opens the cached shell
and records; a queue pushes new records when the network returns, and a pull adds that
account's missing rows from HF. The pull never overwrites a pending local record.

**Limitation:** the HF demo currently uses `/tmp/asha.db`, which is ephemeral. Accounts
and server records reset when the Space is rebuilt or its filesystem is replaced. Enable
HF persistent storage or use a managed Postgres before treating this as durable clinical
storage. There is no email verification. A password reset uses the 8-character recovery
code shown at sign-up; no email is sent.

### Owner admin panel

Open **`/admin`** on the same deployment (for HF:
<https://vssksn-asha-voice.hf.space/admin>). It is a separate, read-only owner view of
accounts and activity: email, joined date, synced visit count, last visit, active
sessions, and a short event feed (account created, signed in/out, visit saved, synced,
edited).

Set both variables on the server before signing in:

```bash
export ASHA_ADMIN_EMAIL=you@example.com
export ASHA_ADMIN_PASSWORD='a-long-unique-password'
docker compose up --build
```

On the HF Space, add the same names under **Settings → Variables and secrets**. They
are read at request time, never baked into the image or the frontend. If either is
missing, `/admin` shows a setup message and the API returns `503`; if the credentials
are wrong, it returns `401`. Admin sessions are separate from worker sessions, stored
only as SHA-256 digests, and expire after 12 hours.

The panel deliberately does **not** show transcripts, patient names, RCH IDs, precise
locations, passwords or record payloads. Events store a count and an event name only.
This is a metadata dashboard, not a clinical review tool; the same ephemeral-database
limit applies.

## Install the app

On Android Chrome, open the live link and tap **App install** in the header. If Chrome
offers the install prompt, accept it; otherwise use **Chrome menu → Add to Home screen**.
The installed app still needs the Space for extraction and sync, and the service worker
keeps the shell usable offline.

A sideloadable Android APK is attached to the latest GitHub release:

**<https://github.com/1919-14/ASHA-Voice/releases/latest/download/asha-voice.apk>**

The latest release is **ASHA-Voice 1.0.0** (`apk-1.0.0`, `versionCode` 6, `versionName`
1.0.0), built from the same `finale` commit as the live demo.

It is a **debug demo APK**, not a Play Store build and not clinically validated. Android
will ask you to allow installs from the browser or file manager. The APK is built by
`.github/workflows/android-apk.yml` from the same web build; the wrapper is Capacitor.
The app package is `org.ashavoice.app`.

## Optional AI assist (Groq)

The app is complete without it: the rule engine extracts, the browser recognises
speech, and every sample works with no key. Set a free Groq key to add two optional
things — a model that reads the transcript alongside the rules, and cloud speech for
phones whose browser recogniser struggles.

```bash
export GROQ_API_KEY=gsk_...      # never commit it
docker compose up --build
```

`docker compose` passes the key through only if it is already in your environment; the
compose file itself contains no secret. On the live Space, the key is set by a human in
**Settings → Variables and secrets → New secret**, name `GROQ_API_KEY`. It is never in
the repo, the image, a build arg or a test fixture.

What changes with a key:

- `POST /api/extract` runs rules **and** the model. Agreement raises confidence;
  disagreement keeps the rule value and sends it to read-back; a value only the model
  produced is amber and read back. The model never overrides a rule silently.
- `POST /api/transcribe` accepts a 30 s recording and returns text. The UI shows a
  **Cloud speech (Groq)** toggle and a privacy line: audio and text go to Groq, demo
  data only.
- During a spoken visit a second silent recording runs beside the browser recogniser.
  When the visit ends, the same clip goes to Whisper and the patient's name is read from
  both transcripts. If the two names differ, Review shows both and asks which one is
  right; it never replaces a name on its own. Without a key this check is skipped.
- `POST /api/summarize` writes the two-sentence summary on each record. Without a key
  the same endpoint uses a deterministic Hinglish template, so summaries never disappear.
- Review shows the engine badge from the response's own `engine` string: `Rules`,
  `Rules + AI`, `Rules + Semantic`, or `Rules + AI + Semantic`.

### In-app helper bot

The round face in the header opens **ASHA Sahayak** on every screen. It answers
questions about the app in Hindi, English or Hinglish, as text and as speech, and it
knows which screen it was opened from. Typed or spoken input both work; a reply is read
out with the browser voice when one exists for the language.

It has its own key so its spend can be capped and revoked on its own. On the live Space
the secret is named **`GROQ_CHAT_API_KEY`**; unset, it falls back to `GROQ_API_KEY`, and
with neither it answers from built-in text instead of calling out.

It is kept inside the app on purpose: the system prompt carries the app's own notes and
a closed refusal list, an obvious code, homework or prompt-theft request is refused
before any call, replies are plain text with no code block, and only the screen name and
the field being asked are sent — never a transcript, patient name, phone number or RCH
ID. Limits are 10 questions per client per minute and 300 a day by default.

Protections on a public deployment: 20 extractions and 6 transcriptions per client per
minute, global daily caps (500 / 200), a 10 MB and 30 s audio limit, `AI_ASSIST=off` as a
kill switch, and no upstream error text or key ever returned or logged. Free-plan rate
limits differ per model and can change; over a limit the rules result is served instead
of failing the visit. Results are labelled by engine everywhere, including the eval.

## Screenshots

Home, at laptop size — one cool-grey surface, depth from two opposing shadows:

![Home screen: neumorphic cards, a raised microphone in a recessed well, and a control panel with language, sound, samples and typing](docs/screenshots/home-1280.png)

The visit flow, captured by driving Chrome against the running app at 390px:

| What I heard | Read-back | Danger sign | Saved |
|---|---|---|---|
| ![Review screen listing extracted fields with status badges and confidence bars](docs/screenshots/review-390.png) | ![Verify screen asking "BP 150 by 100, sahi hai?" with yes and no buttons](docs/screenshots/verify-390.png) | ![Danger screen with a warning icon and the referral message](docs/screenshots/danger-390.png) | ![Saved screen with a check mark and sync status](docs/screenshots/saved-390.png) |

Records and metrics, from the same device:

| Records | Metrics |
|---|---|
| ![Records tab with synced and pending visits](docs/screenshots/records-390.png) | ![Metrics tab with session and server totals](docs/screenshots/metrics-390.png) |

The Help tab teaches the flow with numbered markers on real screenshots:

![Help tab: five steps, each a screenshot with numbered markers and matching points](docs/screenshots/help-1280.png)

Status must never rely on colour: the same review screen in greyscale still reads.

![Review screen in greyscale, where each status is still legible from its icon and word](docs/screenshots/review-greyscale.png)

At 360px the layout still has no horizontal overflow:

![Home screen at 360px wide](docs/screenshots/home-360.png)

To see the microphone export used for real-transcript fixtures, open
<http://localhost:8080/?debug=1> and speak; a **Copy transcript JSON** control appears
with exactly what the recogniser returned.

## Verify it

```bash
bash scripts/clean_start_test.sh     # fresh stack, health through nginx, prints CLEAN_START_OK
cd backend  && ../.venv/Scripts/python.exe -m pytest -q     # 1143 passed, 1 skipped
cd backend  && ../.venv/Scripts/python.exe -m eval.messy   # real-style transcripts, by engine
cd frontend && npm test                                    # 386 passed
python scripts/stress_test.py --requests 2000 --concurrency 48  # see docs/STRESS_TEST_REPORT.md
cd frontend && npm run lint && npm run build               # eslint and tsc
```

On Linux or macOS the backend interpreter is `.venv/bin/python`.

The browser flow is checked by driving Chrome, not by eye:

```bash
# with the stack running and Chrome started with --remote-debugging-port=9222
node scripts/browser_check.mjs layout    # measures the 360px layout, no horizontal overflow
node scripts/browser_check.mjs samples   # runs samples a, b and c through the real UI
node scripts/browser_check.mjs offline   # blocks only the sync endpoint, checks pending then sync
node scripts/browser_check.mjs library   # screenshots of the Records and Metrics tabs
node scripts/browser_check.mjs edit      # corrects a name on Review and reads it back
node scripts/browser_check.mjs hindi     # fails if any Hindi string fell back to English
node scripts/browser_check.mjs voice     # silent answer-by-voice keeps the read-back screen
```

## How it works

[![ASHA-Voice architecture: capture, understand, extract, decide, ask and check, then confirm](docs/figs/architecture.png)](docs/figs/architecture.svg)

Six stages, one request contract. The browser captures and confirms; the API extracts,
scores and checks. The core is a rule engine, not a model: deterministic, testable, no
key, no download. The dialogue is a pure reducer in `frontend/src/state/visitMachine.ts`;
screens render `state.phase` and never decide the next step themselves.

1. **Capture (browser).** Speech, typed text or a demo sample. The microphone stays open
   across pauses, every phrase is kept, and the worker taps **Done** when the note is
   complete. Language and stated noise travel with the request.
2. **Understand (NLP-2 + FED-1).** The API reranks the recogniser's alternatives with a
   domain trigram model, normalises numbers, spellings and Devanagari, then applies aliases
   this device learned from earlier corrections. A local hint cannot overwrite a value
   plainly present in the note.
3. **Extract (rules).** A deterministic engine produces candidates for name, village, BP,
   pregnancy, baby age, symptoms, weight, conditions and next visit. It always runs and
   needs no key; candidates are not facts until they are scored.
4. **Decide (score + NLP-4 cascade).** Each candidate gets confidence, green/check/wrong
   status and a reason. If a required field (name or BP) is still unsettled, the tagger may
   recover a lexicon-resolved name; only then, if still unresolved, the optional LLM is
   called inside a rate limit. `meta.tiers_used` makes the choice visible.
5. **Ask and check (planner + safety).** At most four read-backs, including
   condition-aware asks and a 5% audit of accepted fields. Danger rules run here and again
   on the confirmed values; cross-visit changes are quiet notices, not alerts.
6. **Confirm (browser).** Only uncertain fields are spoken, with yes/no, keypad or voice
   correction and **Kyun?** for the reason. A red field cannot be saved unconfirmed. The
   visit is stored in IndexedDB and queued until sync.

### Under the hood, stage by stage

| Stage | Where the code lives | What actually happens |
|---|---|---|
| Capture | `frontend/src/App.tsx`, `hooks/useSpeechRecognition.ts` | Every phrase is kept until Done; the request carries the transcript, up to 3 alternatives, one utterance confidence, language, noise, today, the last visit and local hints. |
| Understand | `backend/app/nlp/ngram.py`, `normalizer.py`, `api/extract.py` | Rerank alternatives with 0.45 ASR + 0.45 trigram + 0.10 plausibility; normalise number words, spellings, BP separators and symptoms; apply device aliases before rules. |
| Extract | `backend/app/nlp/extractor.py`, `nlp/measurements.py`, `data/measurements.json` | Deterministic regex + lexicon candidates for every field, plus config-driven measurements (temperature, heart rate, SpO₂, breathing rate). The first candidate per field wins; unknown villages are kept for read-back. |
| Decide | `engine/confidence.py`, `engine/cascade.py`, `llm/merge.py` | `0.35*ASR + 0.25*match + 0.20*agreement + 0.20*lexicon`, ×0.9 for risk-bearing numbers. Green ≥0.85 (noisy 0.92), amber ≥0.60. Tagger only for a missing name; optional LLM only if still unsettled; rules stay authoritative. |
| Ask & check | `engine/planner.py`, `audit.py`, `rules.py`, `trends.py`, `api/extract.py` | Only non-green fields are planned, riskiest first, capped at 4. A recorded fever with no temperature adds “Temperature kitna tha?”. With spare room, 5% of green fields are audited. Danger rules run here and again on confirmed values; cross-visit changes are separate quiet notices. |
| Confirm & save | `state/visitMachine.ts`, `lib/storage.ts`, `lib/learning.ts` | A pure reducer handles yes/no/correction/keypad; two unclear answers open the keypad; any unresolved red field must be fixed. Save writes IndexedDB first, then queues sync; corrections update the local hint store. |

### Data flows in detail

[![ASHA-Voice level-3 data-flow diagram: worker access and entry, the extraction pipeline, worker verification and sync, and the supporting flows](docs/figs/dfd-level-3.png)](docs/figs/dfd-level-3.svg)

Four groups: identity and app entry, the extraction pipeline from transcript to planned
read-back, worker verification with local save and sync, and the supporting flows. Each
process lists what it does; solid arrows are the main path and dashed arrows are the
optional model calls (GLiNER, the LLM provider). Open the image for the full size.

For the exact formulas, thresholds, file functions and a worked example with real output,
see **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

**The loop that compounds:** corrections from a saved visit become aliases and confirmed
names in the local store. The next request carries them as hints; the API never stores
them, and **Forget learned corrections** removes them.

**Optional, outside the main path:** FED-2 can share clipped, noised counts (off by
default, published only for keys reported by 3+ devices); BENCH-1 supplies a recorder, a
10-minute script and a scorer. There are no human recordings yet, so no WER is claimed.

### What the browser does and does not tell us

The Web Speech API exposes an utterance-level confidence and sometimes alternative
transcripts. It does **not** expose per-word confidence. Field confidence combines
utterance confidence, agreement across alternatives, match strictness, lexicon score, a
numeral penalty and plausibility. This project never claims per-word confidence.

### What "offline" means here

Extraction runs on the local api container (decision D-001), so **offline normally
covers saving records and the sync queue**, not extraction. When the API is unreachable,
a deliberately limited digit-only fallback reads BP, weight, temperature, baby age, Hb
and pregnancy months. Every fallback field is amber with `offline_lite`, must be read
back, and is replaced by the server result when it returns. It is **not** full offline
extraction and does not parse free text; the app says "Offline, limited" while it is in
use. If browser recognition is unavailable or fails, a **local audio queue** can record a
short clip and keep it only in IndexedDB; it is never uploaded automatically. Deletion
removes the blob, with no key it stays manual-review only, and cloud transcription needs
both the existing key and a per-clip consent tick. Audio is not in the visit sync, logs,
federated payloads or service-worker precache. That limitation is stated here, in the
demo, and on the deck rather than left for a judge to discover.

## Where this goes next

This is a working foundation, not a finish line. The next useful steps are the ones the
current evidence points at:

- **Record real speech.** BENCH-1 is ready; the first honest WER and field-accuracy table
  needs consenting ASHA speakers, not more synthetic prompts.
- **Stress the tagger outside the cascade.** A larger, hand-checked messy corpus would
  decide whether it ever earns a broader role than recovery.
- **Privacy that matches the claim.** FED-2 uses local noise plus a k threshold. Secure
  aggregation and a real consent/retention design come before any wider sharing.
- **More languages and dialects.** The rules and lexicon are demo-scale; a reviewed
  Hindi/Marathi vocabulary and real code-switching data are the bottleneck, not the UI.
- **Field pilot.** Measure time per visit, read-back acceptance, audit drift and sync
  reliability with workers, then re-tune thresholds on that data rather than the
  simulated split.

## Repository map

```
backend/          FastAPI: language core, confidence, rules, planner
  app/  eval/  tests/
frontend/         React + TypeScript build, served by nginx
  src/            screens, hooks, state machine, api client, styles
  Dockerfile  nginx.conf
docs/             CONTRACT.md, ARCHITECTURE.md, DECISIONS.md, QUESTIONS.md,
                  HUMAN_TASKS.md, TASKS.md, phase reports, screenshots
  context/        the specification this project is built against
scripts/          clean_start_test.sh, merge_when_green.sh, browser_check.mjs
docker-compose.yml
```

## Honesty notes

- Danger-sign rules are illustrative and every alert carries `reviewed_by_clinician: false`. They say "consider referral as per protocol" and never diagnose.
- All data is demo data. No real patient information is committed or collected.
- Metrics shown in the app are computed from records actually stored, never typed in.
- Thresholds are the specification's defaults and have not been tuned; tuning is P5, on a dev split.
- Records are saved in IndexedDB and queued. The "pending" pill only clears when the server has actually answered for that record.
- The Hindi strings in `backend/app/data/devanagari.json` were written by a non-native speaker and are awaiting review (H-2).
- The 300-line and test-count claims are checked against the repository, not asserted.

## Licence

MIT. See [LICENSE](LICENSE).
