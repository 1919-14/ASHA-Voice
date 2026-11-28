# PHASE 1: Language core (about 4 h). Backend only, no endpoints.

**Goal:** turn spoken-style text (Roman Hinglish, English, Devanagari, digits) into normalised text and extracted field candidates.
**Inputs:** `07_ENGINE_SPEC.md` sections 1 and 2; `data/hindi_numbers_seed.json`, `symptoms_seed.json`, `villages_demo.json`, `names_demo.json`, `sample_utterances.json`.

## Tasks
- [ ] T1.1 `data/` files in `backend/app/data/` (copy seeds, extend variants).
- [ ] T1.2 `numbers.py`: Roman Hindi, English words, digits, Devanagari digits; composites; fractions (`dedh`, `dhai`, `sava`, `sadhe`).
- [ ] T1.3 Devanagari handling via a transliteration data file; log uncertain mappings to `docs/QUESTIONS.md`.
- [ ] T1.4 `normalizer.py`: case, punctuation, variants, BP separators, number conversion, change log.
- [ ] T1.5 `lexicon.py`: fuzzy match against local lists with rapidfuzz (accept 0.8 and above).
- [ ] T1.6 `extractor.py`: name, village, visit_type, pregnancy_months, pregnancy_weeks, baby_age_days, bp, weight_kg, symptoms, next_visit (with `today`).
- [ ] T1.7 Tests: at least 60 table-driven cases covering numbers (all of 1 to 100 plus composites), BP phrasing variants, weight, months/weeks/days, symptoms, relative dates, Hinglish, English, Devanagari digits, filler words, mixed script.
- [ ] T1.8 `tests/fixtures/real_chrome_transcripts.json` (empty list) and a test that loads it and skips when empty.

## Acceptance
- [ ] A1.1 `pytest` passes with at least 60 new tests.
- [ ] A1.2 Samples a, b, c extract exactly the expected fields.
- [ ] A1.3 No network access; no LLM calls.
## Notes
Chrome may return numbers as digits already; handle both. Never guess Devanagari spellings silently; log them.
