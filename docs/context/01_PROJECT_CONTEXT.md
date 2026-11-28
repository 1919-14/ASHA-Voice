# 01. Project context: what we are building and why

## 1. One-liner
ASHA-Voice lets a community health worker speak a home-visit note and hear back only the parts the system is unsure about, so wrong numbers and dates do not slip silently into health records.

## 2. The hackathon in one paragraph
"India Runs on Voice" is a three-round hackathon by Scaler and Wispr (Wispr Flow is a voice dictation product). Round 1 was three online activities (Idea, Prompt, Impact), all passed by Team TALQ. **Round 2 (this build)**: submit a working voice-first prototype for India: one core flow that works end to end, not a full product. Shortlist is announced 2 Dec; the finale is on campus 13 Dec, where shortlisted teams build and demo in person. Themes: public infrastructure and civic services; healthcare access; inclusive education; livelihoods and small business; everyday access for all. We chose **healthcare access**, extending our Round 1 idea.

Masterclass guidance we follow (Wispr Flow's four questions): problem and user; frequency and scale; why now and why voice; alternatives and why users would switch. Four principles: one tiny core that is exceptionally good; be empirical, not academic; Proven-Better-New; know where the first ten users come from.

## 3. The user and the problem
- **User:** ASHA workers (roughly a million across India per a Google India page). As we understand it (to validate), they visit pregnant women and new mothers at home, support newborn care and immunisation, and keep records that feed registers maintained with the local ANM. Many have limited digital literacy, mid-range Android phones and weak connectivity, and may prefer speaking to writing.
- **Pain (hypotheses to validate):** observe, remember or jot notes, copy into registers later, often at night. Numbers and dates (BP, pregnancy months, weights, due dates) are the easiest to mishear or mis-copy.
- **The central insight, the silent error:** most voice products compete on word error rate. For this user the damaging case is that the system writes a wrong BP or date, the worker cannot easily check it, and the record is wrong for everyone downstream. Reducing silent errors is the heart of the project, and it is measurable.

## 4. Existing solutions and their gaps (from searches on 23-24 Nov 2026)
| Existing | What it does | Gap for our user |
|---|---|---|
| ASHABot (research LLM chatbot) | Answers ASHAs' information needs | Does not capture or verify visit records |
| HealthVaani (Wadhwani AI) | Voice and chat guidance for ASHAs and ANMs (Hindi, English, Hinglish) | Guidance, not record capture |
| Assam ASHA co-design chatbot | Multilingual cervical-cancer screening support | Single topic, not documentation |
| Government apps and paper registers | Official data entry | Form-heavy, text-first (to validate) |
| Doctor scribe tools | Clinic note-taking by voice | Built for clinics, not village visits |
| Generic dictation and ASR (incl. Wispr Flow, Whisper) | Fast speech to text | No domain schema; cannot say which words are wrong |

Not verified: whether any startup, NGO or pilot already does ASHA visit record capture by voice.

## 5. Our solution: the tiny core
A spoken visit note becomes a correct register entry in about a minute, with only the uncertain fields read back.
- **Proven:** speech-to-text and text-to-speech work well enough to build on.
- **Better:** records are verified by the speaker, not blindly trusted.
- **New:** confidence-gated read-back: speak back only uncertain fields, in her language, and accept voice corrections.

Supporting features (only after the core works): danger-sign prompts (assistive, never diagnostic), offline saving with a sync queue, a supervisor records view, and metrics computed from real records.

## 6. Wispr Flow's role (be honest)
- Wispr Flow is a system-wide dictation tool (types where the cursor is; many languages; filler cleanup; personal dictionary; command mode; coding-tool extensions).
- **Build tool:** the team dictates prompts, code and documents with Flow.
- **Baseline:** we compare against plain dictation (Flow-style) in our evaluation.
- **Not our runtime:** an offline worker on a basic phone needs our own speech path. We have not verified that Flow's API is open to hackathon teams; do not depend on it.
- Language caveat to verify on real devices: docs say one language per dictation and a manually selected Hinglish mode, while the hackathon page implies mixing mid-sentence.

## 7. What we promised in Round 1 (the build must be consistent with this)
### Activity 1: Idea (as submitted)
```
ASHA-Voice: speak the visit, hear back only what's uncertain

Problem and user. ASHA workers, roughly a million across India, visit homes to track pregnancies, newborns and immunisations. They then copy details like BP, dates, doses and village names into registers and forms, often later at night. Existing voice help for them answers their questions but does not capture their records. And when speech tools do transcribe, mistakes slip in silently, because many users cannot easily read and check the output.

Frequency and scale. This happens after every home visit, every working day, for every worker. A wrong date or BP reading can matter for care, and the pain repeats across a very large workforce.

Why now, why voice. Speech models for Indian languages and small on-device models now run well enough to work offline in villages. Voice suits the user: her hands are busy, her time is short, and speaking is easier than writing. Most importantly, voice lets us verify by listening. The system reads back only the uncertain parts ("Was the BP 150 over 100?") and she corrects by speaking. Typing and forms cannot do this for users with limited literacy.

Alternatives and why switch. Today there are paper registers and late-night copying, form-heavy government apps, and Q&A chatbots that do not capture records. Plain dictation cannot tell which words it got wrong. We start from her existing workaround, narrating what she saw, and capture that narration directly. She switches because it removes the copying.

The tiny core. One thing done exceptionally well: a spoken visit note becomes a correct register entry in about a minute, with only the uncertain fields read back. Proven: speech-to-text works. Better: it is verified, not blind. New: confidence-gated read-back.

Empirical, not academic. We will record realistic visit notes in at least two dialects and measure the silent error rate (wrong fields never flagged), field accuracy, and the extra seconds the read-back costs, compared with plain transcription. We will report only what we measure.

First ten users. We plan to reach ten ASHAs through a local health centre or ANM contact, watch them use the first version, and fix what confuses them.
```
### Activity 2: Prompt (as submitted; the UX strings and flow here are the reference)
```
Build a mobile-first web app prototype called ASHA-Voice. Use demo data only and show a banner: "Demo only. Not medical advice."

USERS
ASHA community health workers in India who visit pregnant women and newborns at home. Many have limited literacy, use a mid-range Android phone with weak network, and speak Hindi, English or Hinglish (mixed) with regional accents (for example Malwi or Bhojpuri-influenced Hindi). Add a language toggle: Hindi, English, Hinglish (default Hinglish). UI: very large buttons, high contrast, icon plus short Hindi and English label, works at 360px width, no typing needed.

VOICE FLOW
1. Home: one large mic button "Bolo / Speak". App says: "Namaste. Visit ke baare mein bolein." She taps once.
2. Listening: pulsing ring and live transcript using the browser Web Speech API (hi-IN or en-IN). Stop after 2 seconds of silence or on a second tap. Example she says: "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."
3. Understanding: show a record card with fields: name, village, visit type (antenatal, newborn, immunisation), pregnancy weeks or baby age in days, blood pressure, weight, symptoms, next visit date. Each field has a confidence badge: green 0.85 or above, amber 0.6 to 0.85, red below 0.6. Extract with rules for Hindi number words (ek sau pachaas = 150, dedh = 1.5, saat mahine = 7 months); if an LLM API key exists, use it with a JSON schema, otherwise use the rules only.
4. Verify loop: only amber and red fields, one at a time, highest risk first (blood pressure, dates, weight, names), maximum 4 per visit. App speaks: "BP ek sau pachaas by ek sau, sahi hai?" with large Haan and Nahi buttons. She can say "haan", "sahi", "nahi", or the correction ("nahi, ek sau bees by assi"). Haan turns the field green. A correction replaces the value, turns it green and is logged. Green fields are never read back.
5. Danger-sign check: rules in an editable dangerRules.json. Example: systolic 140 or more, or diastolic 90 or more, with headache in pregnancy, or a newborn not feeding with fever. Show a red banner and speak: "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein." Add: "This assists and does not diagnose."
6. Save: speak "Record save ho gaya." Store in IndexedDB, show "Saved offline, will sync later", and add a supervisor tab listing records with counts of read-backs and corrections.
7. Metrics panel: fields auto-accepted, read back, corrected, time per record, and a silent-error check on the three samples using hidden ground truth.

WHEN THINGS GO WRONG
- No speech or very low volume for 4 seconds: say "Awaaz saaf nahi aayi. Phone paas laakar dobara boliye." and show retry. After 2 failures offer sample chips and a large keypad.
- Loud background noise: show a "Shor zyada hai" icon and lower the confidence threshold so more fields are verified.
- Accents and spelling variants: normalise with a lexicon (pachaas, pachas; assi, aasi; sar dard, sir dard) and fuzzy-match names and villages against a local list, accepting a match score of 0.8 or higher.
- Mixed language: accept Devanagari and Roman text in one sentence, and map both Hindi and English number words ("one fifty by one hundred").
- Misheard numbers: blood pressure outside 70-250 over 40-150, or systolic not above diastolic, is red and always read back. If two readings are plausible, ask: "Ek sau pandrah ya ek sau pachaas?"
- Unknown language: say "Main Hindi ya English samajhta hoon. Dobara boliye."
- Two failed corrections: show a large numeric keypad for that field only.
- Microphone denied or Web Speech API unsupported: switch to sample chips and typing with a clear banner.
- Never save a red field without confirmation.

BUILD DETAILS
Single-page React app with Tailwind, SpeechRecognition and speechSynthesis (hi-IN, en-IN), idb for IndexedDB, no backend required, plus an optional FastAPI sync stub. Record JSON: {id, name, village, visitType, weeks, ageDays, bp:{sys,dia}, weightKg, symptoms[], nextVisit, confidence:{}, readBacks, corrections, createdAt, synced:false}. Sample chips: (a) the Sunita sentence above; (b) "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai."; (c) "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo."

ACCEPTANCE TESTS: (1) sample (a) completes with only blood pressure read back; (2) the danger rule fires for (a) and (b); (3) everything works offline; (4) no red field is saved unconfirmed; (5) at most 4 read-backs per visit.
```
### Activity 3: Impact (as submitted)
```
Who benefits, and roughly how many: ASHA community health workers, roughly a million across India, are the people whose day changes. Because each ASHA serves the women and children of her area, every worker we help improves records for many families. Pregnant women and newborns benefit indirectly, because records and follow-ups depend on correct entries made at the visit. ANMs and supervisors who receive these records also benefit from cleaner data. We start with ten ASHAs and aim to scale from there.

What changes compared with today: Today an ASHA observes during a visit, remembers or jots notes, and copies them into registers and forms later, often at night. Dictation tools could help, but they write silently, so wrong numbers and dates pass unnoticed because she cannot easily proofread. With ASHA-Voice she speaks the visit in her own language right after it, while details like dates and weights are fresh. The app fills the record, reads back only the fields it is unsure about, and she corrects by voice. If a possible danger sign appears, it prompts her to follow protocol, never as a diagnosis. Errors move from silent to caught, and copying moves from hours later to about a minute.

Where Wispr Flow fits: Flow turns speech into clean text quickly, but it cannot tell which words it got wrong. We add that missing layer: field-level verification by listening. Concretely, (1) our team builds the product hands-free by dictating prompts, code and documents with Flow; (2) we use Flow dictation as our baseline input, then measure how many silent errors our read-back loop catches on top of it; (3) ANMs and supervisors can dictate review notes with Flow in any field. If Flow's developer access is available to us, we will also test it as one speech engine.

How you'd know it worked: We will measure against plain Flow-style dictation on a recorded set of realistic visit notes in at least two dialects. Targets we are setting, not results we have: (1) silent error rate, meaning wrong fields never flagged, at least half of the baseline; (2) a median of 60 seconds or less per record; (3) no more than 4 read-backs per visit; (4) at least 90 percent of scripted danger cases flagged. In first use with ten ASHAs, at least seven should come back in the second week without being asked.

The main risk: Speech recognition may be weaker on real dialects and noisy homes than on our test samples. That would trigger too many read-backs and make the app slower than writing, so workers would stop using it. We also have not yet validated the workflow with real ASHAs, and any danger-sign rules must be reviewed by health professionals before real use. Our hackathon results come from recorded test samples, not a field deployment. We cap read-backs, report results per dialect and noise level, and treat the first ten users as the real test.
```
Targets we set (hypotheses to measure, not results): silent error rate at most half of the baseline; median 60 seconds or less per record; at most 4 read-backs per visit; at least 90 percent of scripted danger cases flagged; of ten first users, at least seven return in week two.

## 8. Team and constraints
Team TALQ: Sai Narayana (owner, tech lead; stack Python, JavaScript, React, FastAPI, Neo4j, FAISS, PyTorch, Docker) and Ram Shukla (senior; product, validation, deck, pitch). One open team place. Time left is about 2.5 days. Nothing is validated with real ASHAs yet. Clinical rules need professional review before any real use.

## 9. What we explicitly do NOT claim
Per-word ASR confidence from the browser; full offline speech or extraction; real-world outcomes; clinical accuracy; that Wispr Flow runs inside our product; that no competitor exists for ASHA record capture.
