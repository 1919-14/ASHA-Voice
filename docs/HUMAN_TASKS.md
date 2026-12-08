# Human tasks

Things only a person can do. The agent prepares everything it can, then records the
need here and on the matching `[HUMAN-n]` issue. An agent must never close a
`human-task` issue.

Owners: **Sai** (tech lead) and **Ram** (product, Hindi review, deck, pitch).

Deadline for all of these: **Monday 30 November 2026, 23:59 IST.**

---

## Blocking the quality of the core

### H-1: Capture 20 to 30 real Chrome transcripts
**Why an agent cannot do it:** there is no microphone and no real Chrome speech engine
in the build environment. Synthetic utterances cannot show how `hi-IN` actually
tokenises, which is the input the normaliser must survive.

**What the agent provides:** a dev-only "Copy transcript JSON" control in the app,
behind a debug toggle (added in P3). It copies exactly

```json
{"text": "...", "alternatives": [{"text": "...", "confidence": 0.0}], "asr_confidence": 0.0, "lang": "hi|en|hinglish"}
```

which is the shape `backend/tests/fixtures/real_chrome_transcripts.json` expects.

**What to do:** speak the three sample utterances plus varied real notes, in quiet and
noisy settings, in Hindi, Hinglish and English. Paste each JSON object into the
fixture file's list. If the file stays empty, the test suite skips that case and says
so; it must never pretend real transcripts were used.

### H-2: Hindi speaker review of the lexicons
**Why:** the agent's Hindi number words, symptom synonyms and Devanagari mappings are
plausible but unreviewed. A wrong synonym silently maps the wrong symptom.

**Files:** `backend/app/data/` (numbers, symptoms), and the Devanagari transliteration
table added in T1.3.

**Ask:** mark anything that is wrong or unnatural, and add the spellings an ASHA would
actually say.

### H-3: A clinician glance at the danger wording
**Why:** the four danger rules are illustrative and carry
`reviewed_by_clinician: false`. The wording ("consider referral as per protocol") is
deliberately cautious, but a professional should confirm it is not misleading.

### H-3b: Clinician review of the open-illness catalogue
**Why:** `backend/app/data/open_issues.json` decides when a fever, cough, diarrhoea,
vomiting, wound infection or pain stays open and which follow-up is asked. The triggers
and resolve phrases ("theek ho gaya", "ab nahi hai") are linguistic, but the follow-up
fields are a clinical choice. A professional should confirm that the questions are safe
and that no entry implies a diagnosis. The feature recalls what the worker already
said; it does not diagnose, and the app says so.

---

## Blocking the demo and submission

### H-4: Test the real microphone flow in Chrome
Laptop and Android phone, quiet and noisy, including the deny-microphone path and the
unsupported-browser path. The agent tests these with fakes only and will say so.

### H-5: Airplane-mode save, then reconnect and sync
Confirms the offline claim that is actually being made: saving and the queue. With the
network still off, open **Tracker** and confirm the survey count and deadlines fill from
the same device records.

### H-6: A second person clones and starts the app
`git clone`, then `docker compose up --build`, then open `http://localhost:8080`. This
is an explicit hackathon deliverable. The agent verified the flow on this machine but
cannot verify someone else's.

### H-7: Record the 3-minute demo video
Use `docs/DEMO_SCRIPT.md`. Upload public or unlisted.

### H-8: Build the deck PDF
Use `docs/DECK_OUTLINE.md`. Every number must come from `docs/EVAL_RESULTS.md`. Cover
the four required points. Do not claim per-word ASR confidence or offline extraction.

### H-9: Confirm the repo is public while logged out
And that it contains no secrets.

### H-10: Submit once, before the deadline
Target Monday 30 November afternoon IST, not 23:59. One submission only.

### H-11: Update links that pointed at the old Space
The Space `vssksn/sre-memory-agent` was renamed to `vssksn/asha-voice`; the old URL now
returns 404. Update the résumé, GitHub profile and LinkedIn links to
<https://vssksn-asha-voice.hf.space/>.

### H-12: Review the renamed Space's settings
The old Space's secrets and variables were left untouched during the rename. Open the
Space settings and remove anything the previous app needed.

### H-13: Test the microphone on the live URL
Open the direct `*.hf.space` link on an Android phone in Chrome and on a laptop. The
agent could not test audio. If the microphone is blocked, use the sample buttons.

### H-14: Confirm the Space recovers after sleeping
Leave the Space idle, then load it again and record how long the first request takes.
Free CPU sleeps; the page should come back within a minute.

### H-15: Add the live URL to the submission form
The live-link field is optional and never blocks the submission. Use the direct URL in
`docs/LIVE_LINK.md`.
### H-16: Create a free Groq key and set it as a Space secret
1. Sign in at <https://console.groq.com> and create an API key.
2. In the Space: **Settings → Variables and secrets → New secret**.
3. Name `GROQ_API_KEY`, value `gsk_...`, save; the Space restarts.
4. Locally: `export GROQ_API_KEY=gsk_...` before `docker compose up --build`.

Never put the key in the repo, a Dockerfile, a build arg or a screenshot. `AI_ASSIST=off` turns both AI features off instantly.

### H-17: Run one real visit with the key
Speak a real note in Hindi and in Hinglish; check the badge says "Rules + AI" and a summary appears on the record.

### H-18: Confirm the model IDs still exist
`openai/gpt-oss-120b` and `whisper-large-v3-turbo` are defaults. Groq retired
`llama-3.3-70b-versatile` for free and developer tiers on 16 August 2026, so a key made
after that date gets `llm_status: model_unavailable` with the old ID. Override with
`GROQ_LLM_MODEL` / `GROQ_STT_MODEL` if the console lists different names;
`GET /api/capabilities` shows what the deployment is using.

### H-19: Review the new Devanagari entries
`backend/app/data/devanagari.json` gained relations, BP spellings, numbers 21-99 and symptoms. A Hindi speaker must confirm them (Q-003).

### H-20: Test cloud speech on an Android phone
The Groq recording path is mocked in tests. With a key, tick "Cloud speech (Groq)", record 10 s, check the transcript and privacy line.

### H-21: Check the tracker with real visits for one person
Save a visit with a name, village and next date a few days ahead. Save a second visit for
the same person before that date with no new date and confirm the deadline disappears
(the newest visit owns the plan). Save a third that sets a new date and confirm only that
date shows. Also check that a visit missing a village appears under "no next date" rather
than being merged with the named patient. The unit tests encode this rule; a real set of
visits is the honest confirmation.


---

## Notes from the build

- The 20 to 30 real transcripts are the single highest-value human input: they convert
  the normaliser from "handles my examples" to "handles Chrome's actual output".
- Nothing in the app requires an account, a key or a purchase, so there is no billing
  or credential task.

### H-22: Install and update the PWA on an Android phone
Open the live Space in Android Chrome, install it from the menu, open it once online,
then turn data off and reload: the shell should open and any new extraction should fail
honestly, not show cached patient data. Deploy a new build and reopen: the **Update
karein** banner should appear; tap it and confirm the new asset hash is served. Record
the phone model and Chrome version. This is a manual check because jsdom has no service
worker.

### H-23: Supply an official milestone amount and source
Every `amount_inr` in `backend/app/data/incentives.json` is `null` and every `source` is
empty, so the app shows no money. If a supervisor supplies an official figure and a
written source, enter both, mirror the change in `frontend/src/data/incentives.json`, and
have the supervisor confirm it before a build. Do not add an amount without a source;
the app calls these workflow milestones, not an entitlement or earnings estimate.

### H-24: Check the register summary against a paper register
On a phone, open **Tracker → ANM register summary**. Confirm the pregnant/newborn grouping
matches what the ANM expects, that a missing value is shown as `—`, and that **Print**
does not clip a wide table (A4 landscape). Download the CSV and open it in a spreadsheet:
names with commas/quotes must stay in one cell, and a name beginning `=` must not run as
a formula. The summary is deliberately not an official RCH/NHM format.

### H-25: Try a failed note and the limited offline fallback
With the API unreachable, submit a note. If it contains only BP/weight/temperature/baby
age/Hb/pregnancy months, the review screen must say **Offline, limited** and every field
must be amber; restore the API and confirm the server replaces it without duplicate
fields. For free text with no digits, check the exact note appears under **Notes needing
review** in Records and that retry and delete work. This path is not full offline
extraction and stores text, not audio.

### H-26: Check the local audio queue on a phone
With browser speech recognition blocked, tap **Record** in the voice-note panel, speak a
few seconds, then **Stop**. Confirm the clip stays in the list after a reload, that no
network request carried audio, and that **Delete clip** removes both the row and the blob.
If a cloud key is configured, confirm **Transcribe with cloud** is disabled until the
per-clip consent box is ticked; after a successful transcription the clip should disappear
before the visit starts. If no key is configured, only manual review and delete should be
available.
