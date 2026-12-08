# Deck outline (four required points, text-first)

Export as a PDF whose text is extractable (`pdftotext deck.pdf -` must show all four
sections). Numbers below come from `docs/EVAL_RESULTS.md`; do not add any others.

## 1. Problem and solution

**Title:** ASHA-Voice — a voice-first visit note that refuses to guess.

- An ASHA worker writes roughly thirty visit notes a day, by hand, after the visit. The
  numbers are the part that matters — blood pressure, weight, baby's age — and they are
  the part a tired worker at the end of a round is most likely to write down wrong.
  Nobody catches it: the note looks complete.
- **Solution:** speak the visit in Hinglish. The app extracts the fields, scores each one,
  and reads back **only the uncertain ones** — four questions at most — before saving.
- **What is built:** a working app (`docker compose up --build`, no keys), extraction in
  Devanagari and romanised Hinglish, the confidence gate with voice read-back and
  correction, seeded danger rules, offline save with a sync queue, records and metrics
  tabs, and a reproducible evaluation.

**One number for this slide:** silent error — a wrong field never questioned — 40.5%
plain dictation against **12.0%** with the gate, on the simulated test set.

## 2. Who it is for, and how many

- Roughly **one million ASHAs** in India (public Google India figure), each covering
  about 200 households.
- Direct users: ASHAs. Indirect beneficiaries: pregnant women and newborns whose records
  they keep. Also ANMs and supervisors, who read the records later.
- **Start small:** ten ASHAs through one local health centre or an ANM contact. Watch the
  first weeks, fix the friction, then approach an NGO or a state health mission.

**Honesty line for this slide:** this is a record-keeping assistant, not a diagnostic
device, and it is not clinically validated.

## 3. Dependencies, and what happens if they get costly or stop

| Dependency | Used for | If it gets costly or stops |
|---|---|---|
| Browser speech recognition (Chrome) | Speech in | Typed input and three sample visits already exist; a server-side open-source ASR can be added behind the same interface |
| Browser speech synthesis voices | Read-back | The question is shown large on screen; an open-source TTS can replace the voice |
| Docker + open-source libraries (FastAPI, React, rapidfuzz) | Everything else | No paid services anywhere; self-hostable on one small VM |
| Groq API (optional) | Model extraction, cloud speech, summaries | Off without a key; rules and the browser recogniser carry the demo; swappable provider |
| Wispr Flow | Build tool and evaluation baseline only | Not a runtime dependency; the app runs without it |

**State the boundary plainly:** offline normally means **saving and the sync queue**.
Extraction runs on our backend. A limited digit-only fallback covers six measurements
when the API is unreachable, every fallback value is read back, and it is **not** full
offline extraction.

## 4. Launch plan

1. **Ten ASHAs, one health centre**, with an ANM as the local contact. Measure: notes per
   day, read-backs per visit, corrections caught.
2. **Fix friction** from what those ten actually do, not what we assumed.
3. **Partnerships:** an NGO already working with ASHAs, then a state health mission.
4. **Supervised pilot** with permissions, and clinical review of the danger wording and
   the scoring thresholds by professionals before any real use.

## Appendix slides (optional, keep if time allows)

- **The gate in one diagram:** extract → score per field (transcript evidence,
  alternatives, plausibility, numeral penalty) → green accepted, amber/red read back,
  cap four → red can never be saved unconfirmed.
- **Evaluation method and limits:** 180 scripted track-aware utterances, seed 42, 90/90
  dev/test, simulated recognition errors at three noise levels, simulated worker. Danger
  recall is 100.0% on 39 scripted cases because the rules are re-run on the confirmed
  values before saving. ANC is the weakest track at 14.4% silent error.
- **Test evidence:** 1048 backend tests (1 skipped), 363 frontend tests, clean-clone start,
  `CLEAN_START_OK`.
