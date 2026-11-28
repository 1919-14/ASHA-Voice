# 11. Evaluation specification (honest numbers)

## 1. Purpose
Produce reproducible numbers that show the effect of confidence-gated read-back. We follow "empirical, not academic": measure, state assumptions, report only what the code produced.

## 2. What the evaluation is NOT
It is not a field study and not real-ASR accuracy. ASR errors are simulated with a seeded generator on scripted utterances, and worker behaviour on read-back is simulated. Any real Chrome transcripts a human adds are reported separately with their size.

## 3. Dataset
- 60 scripted visit utterances in Hinglish and English: 30 antenatal, 20 newborn, 10 immunisation, each with ground-truth fields.
- Generated from templates with a fixed seed (42). Split into development (30) and test (30) by id parity, fixed in code.

## 4. Perturbation (simulated ASR errors)
Seeded generator with low, medium and high noise: numeral confusions (15 vs 50, 60 vs 16, 115 vs 150), dropped digits, name and village phonetic swaps, dropped filler or key words, mixed-script noise. Also vary the simulated utterance confidence and provide 1 to 3 alternatives with plausible disagreement.

## 5. Systems compared
- **A plain:** extractor output accepted as is, no read-back (stands in for plain dictation).
- **B gate (ours):** read back non-green fields, cap 4.
- **C read-all:** read back every field (shows the cost of over-verifying).

## 6. Worker simulation (an assumption)
When a field is read back: if the value is right she confirms; if wrong she supplies the truth with probability 0.9 (parameter). Estimated cost 4 seconds per read-back (state it as an assumption).

## 7. Metrics
- **Silent error rate (headline):** wrong fields in the final record that were never read back, divided by all fields.
- **Field accuracy before and after verification** (numbers and dates reported separately).
- **Error-flag recall:** share of wrong fields the gate flagged for read-back.
- **Flag precision:** share of flagged fields that were actually wrong.
- **Read-backs per visit** and **share of visits needing more than 4**.
- **Estimated extra seconds per visit** (assumption stated).
All by noise level, for A, B and C.

## 8. Protocol (avoid overfitting)
1. Tune confidence thresholds and weights **only on the development split**.
2. Freeze the config.
3. Run once on the test split and report.
Write the chosen values and the seed into `docs/EVAL_RESULTS.md`.

## 9. Reproduction
`docker compose run --rm api python -m eval.run` must produce identical tables each run and write `docs/EVAL_RESULTS.md`. Include a metric-math test on a tiny dataset.

## 10. Reporting rules
Every table states its assumptions. No number appears in README, deck or video that is not in `docs/EVAL_RESULTS.md` or computed live in the app. Targets from Round 1 (silent error at most half of baseline; 4 or fewer read-backs per visit; danger-case recall of at least 90 percent on scripted cases; median time) are hypotheses; report whether the simulation met them, honestly, including misses.
