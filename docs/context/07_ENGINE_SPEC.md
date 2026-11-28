# 07. Engine specification

## 1. Normaliser (`nlp/normalizer.py`, `nlp/numbers.py`)
- Lowercase; strip punctuation; collapse spaces.
- Unify variants: `sar dard | sir dard | headache` -> one token form; `bukhar | fever`; `doodh nahi pee raha | not feeding`.
- Blood pressure separators `by | upar | over | / | slash | ke upar` -> one token.
- Convert number words to digits in place: Roman Hindi (see `data/hindi_numbers_seed.json`), English words, ASCII digits, Devanagari digits (U+0966 to U+096F). Support composites ("ek sau pachaas" = 150, "one fifty" = 150), `dedh` = 1.5, `dhai` = 2.5, `sava X` = X + 0.25, `sadhe X` = X + 0.5, `sau` = 100.
- Chrome's Hindi recognition often returns Devanagari text and may already convert numbers to digits. Handle Devanagari words via a transliteration data file; add uncertain entries to `docs/QUESTIONS.md` for a Hindi speaker to review.
- Return the normalised text plus a list of changes made (used for `reasons`).

## 2. Extractor (`nlp/extractor.py`)
Returns candidates for each field with `value`, `span`, `match_type` (`strict` or `loose`), and for names/villages a fuzzy `match_score` against local lists (rapidfuzz, score threshold 0.8 to accept).
| Field | Rule sketch |
|---|---|
| name | First capitalised or leading token(s) before a comma or `ka|ki|ke`; fuzzy match to `names.json` |
| village | After `gaon|village` (also Devanagari equivalents); fuzzy match to `villages.json` |
| visit_type | Keywords: antenatal (`mahine`, `pregnant`, `garbhvati`), newborn (`bachcha`, `din ka`, `newborn`), immunisation (`teeka`, `vaccine`) |
| pregnancy_months | `N mahine` (1-10) |
| pregnancy_weeks | `N hafte|weeks` (4-42) |
| baby_age_days | `N din ka` or `N days old` (0-365) |
| bp | `bp|blood pressure` + number + separator + number, or `N/N`; `strict` when keyword present, `loose` when inferred from two numbers |
| weight_kg | `weight|vajan` + number + `kilo|kg` |
| symptoms | lexicon in `data/symptoms_seed.json` -> canonical codes |
| next_visit | Relative terms (`kal`, `parson`, `agle hafte`, `N din baad`) -> ISO date from `today` |

## 3. Confidence (`engine/confidence.py`) (all weights/thresholds in ONE config file so they can be tuned)
```
base = 0.35*asr + 0.25*match + 0.20*agreement + 0.20*lexicon_or_1
confidence = clamp( base * numeral_penalty * validity , 0, 1 )
```
- `asr`: utterance confidence (default 0.8 if missing).
- `match`: 1.0 strict, 0.6 loose.
- `agreement`: fraction of provided alternative transcripts that yield the same value for this field (1.0 if no alternatives, with reason `single_asr_alternative`).
- `lexicon_or_1`: fuzzy match score for names/villages; 1.0 otherwise.
- `numeral_penalty`: 0.9 for numeric fields.
- `validity`: 0 if `plausibility.json` rejects the value, else 1.
- Status: green >= 0.85, amber 0.60 to 0.85, red < 0.60. If `noise_level = high`: green threshold 0.92.
- Hard rules: invalid -> always red. BP and dates never green below 0.85.
These are starting values. Tune thresholds only on the development split (see `11_EVALUATION_SPEC.md`).

## 4. Rules (`engine/rules.py`, `rules/*.json`)
- Plausibility (seed in `data/plausibility_seed.json`): systolic 70-250, diastolic 40-150, systolic greater than diastolic, weight 1-150 kg, pregnancy_months 1-10, pregnancy_weeks 4-42, baby_age_days 0-365, next_visit not in the past.
- Danger rules (seed in `data/danger_rules_seed.json`): illustrative, editable, `reviewed_by_clinician: false`. Alerts return the exact spoken text from the contract. They never diagnose.

## 5. Planner (`engine/planner.py`)
Read back all non-green fields. Order by risk weight (bp, dates and weights, names, others), then lowest confidence. Cap at 4. Never include green fields. Prompt text from the templates in `06_API_CONTRACT.md`.

## 6. Answer classifier (`engine/answer.py`)
- confirm: `haan, ha, ji, sahi, theek, yes, correct, right` (and Devanagari equivalents)
- reject: `nahi, nahin, galat, no, wrong`
- correct: a parseable value for that field appears (with or without a reject word)
- unclear: anything else
Reuse the normaliser and number parser to read corrected values.

## 7. Dialogue state machine (frontend, `state/`)
```
IDLE --tap mic or sample--> LISTENING
LISTENING --final transcript--> PROCESSING     (silence 2s or second tap ends listening)
LISTENING --no usable speech 4s--> ERROR(retry prompt) --after 2 failures--> IDLE(sample buttons shown)
PROCESSING --/api/extract ok--> REVIEW         PROCESSING --fail--> ERROR(server message; samples still work)
REVIEW --readback_plan non-empty--> VERIFYING(i=0)    REVIEW --plan empty--> DANGER_CHECK
VERIFYING.SPEAKING --prompt spoken--> AWAITING_ANSWER
AWAITING_ANSWER --confirm--> field=green, i+1
AWAITING_ANSWER --correct--> value replaced, green, corrections+1, i+1
AWAITING_ANSWER --reject without value--> ask "Sahi value bolein"
AWAITING_ANSWER --unclear x1--> re-ask   --unclear x2--> KEYPAD (large numeric keypad for that field) --submit--> i+1
VERIFYING --i == plan length--> DANGER_CHECK
DANGER_CHECK --alerts present--> DANGER (red banner, spoken message) --continue--> SAVE
DANGER_CHECK --none--> SAVE
SAVE --written to IndexedDB + queue--> SAVED (spoken "Record save ho gaya.")
Rule: a red field never reaches SAVE without being confirmed, corrected or entered by keypad.
```
Implement as a pure reducer with exhaustive unit tests for every transition.

## 8. UX strings
| Moment | Hinglish | English |
|---|---|---|
| Greeting | Namaste. Visit ke baare mein bolein. | Hello. Tell me about the visit. |
| Silence 4s | Awaaz saaf nahi aayi. Phone paas laakar dobara boliye. | I could not hear you clearly. Hold the phone closer and try again. |
| Noisy | Shor zyada hai | It is noisy here |
| Unknown language | Main Hindi ya English samajhta hoon. Dobara boliye. | I understand Hindi or English. Please try again. |
| Ask correct value | Sahi value bolein. | Please say the correct value. |
| Danger | Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein. | Possible danger sign. Please consider referral as per protocol. |
| Saved | Record save ho gaya. | Record saved. |
| Offline | Offline saved, will sync later | Saved offline, will sync later |
| Banner | Demo only. Not medical advice. | Demo only. Not medical advice. |
Always add on screen with the danger banner: "This assists and does not diagnose."

## 9. Appendix C: sample utterances
See `data/sample_utterances.json`. Expected results:
- (a) "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur." -> name=Sunita; pregnancy_months=7; bp=150/100; symptoms=[headache]; village=Rampur; danger alert `preg_high_bp_headache`.
- (b) "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai." -> name=Meena; baby_age_days=10; symptoms=[not_feeding, fever]; visit kind newborn; danger alert `newborn_not_feeding_fever`.
- (c) "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo." -> name=Kavita; pregnancy_months=6; bp=120/80; weight_kg=55; no danger alert.
