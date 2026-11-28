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

---

## Blocking the demo and submission

### H-4: Test the real microphone flow in Chrome
Laptop and Android phone, quiet and noisy, including the deny-microphone path and the
unsupported-browser path. The agent tests these with fakes only and will say so.

### H-5: Airplane-mode save, then reconnect and sync
Confirms the offline claim that is actually being made: saving and the queue.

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

---

## Notes from the build

- The 20 to 30 real transcripts are the single highest-value human input: they convert
  the normaliser from "handles my examples" to "handles Chrome's actual output".
- Nothing in the app requires an account, a key or a purchase, so there is no billing
  or credential task.
