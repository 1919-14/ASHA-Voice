# PHASE 5: Evaluation harness (about 3 h)

**Goal:** reproducible, honest numbers for the deck. See `11_EVALUATION_SPEC.md`.

## Tasks
- [ ] T5.1 `eval/build_dataset.py`: 60 scripted utterances (30 antenatal, 20 newborn, 10 immunisation) with ground truth, seed 42; dev/test split by id parity.
- [ ] T5.2 `eval/perturb.py`: seeded simulation of ASR errors at low, medium, high noise (numeral confusions, dropped digits, name/village swaps, dropped words, mixed script). Document that this simulates errors.
- [ ] T5.3 `eval/run.py`: systems A (plain), B (gate, cap 4), C (read-all); simulated worker (supplies truth with probability 0.9 when read back and wrong; confirms when right); tune thresholds only on dev, then run once on test.
- [ ] T5.4 `eval/report.py`: writes `docs/EVAL_RESULTS.md` with tables by noise level, assumptions, seed, command.
- [ ] T5.5 Optional: report real transcripts separately if the fixture file is not empty.
- [ ] T5.6 Test: metric math on a tiny dataset.

## Acceptance
- [ ] A5.1 `docker compose run --rm api python -m eval.run` reproduces identical tables each run.
- [ ] A5.2 `docs/EVAL_RESULTS.md` contains only numbers produced by the code and states all assumptions.
