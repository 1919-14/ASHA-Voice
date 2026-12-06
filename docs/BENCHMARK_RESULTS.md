# Benchmark results (BENCH-1)

## Status: no human recordings yet

The kit is built and the protocol is fixed. **No ASHA or other human recordings exist
in this repository, so there is no measured WER and no measured field accuracy here.**
Do not quote a benchmark number from this project until someone has run the kit and
filled the table below.

The generated script is seeded and synthetic (`tools/benchmark/script.csv`): 100
prompts, six seconds each, ten minutes, 60 maternal and 40 child visits. It is a
recording script, not a test set with measured outcomes.

## Protocol

1. Generate `script.csv` with `python tools/benchmark/make_script.py`.
2. Record the prompts with `tools/benchmark/index.html`, or paste transcripts
   collected elsewhere. Use one consenting speaker per session, note the device,
   microphone and noise level.
3. Export `benchmark-recordings.csv`. Fill `pred_json` from the app if field accuracy
   is wanted.
4. Score with `python tools/benchmark/score.py benchmark-recordings.csv`. Keep the
   resulting CSV and JSON out of git; only aggregate numbers belong here.

## Measurements

| Session | Speaker / dialect | Device and microphone | Utterances | WER | Field accuracy |
|---|---|---|---|---|---|
| — | — | — | 0 | not measured | not measured |

Report WER as a corpus ratio (total word edits over total reference words), not the
mean of per-row WERs. Field accuracy counts exact matches for `name`, `village`,
`bp`, `pregnancy_months`, `baby_age_days` and set equality for `symptoms`.

## What the scorer does not do

- It does not transcribe audio; capture is separate.
- It does not call `/api/extract` by itself; paste the app's fields or add that wiring.
- It makes no significance claim from 100 prompts, and one speaker is one speaker.

The existing sentence-level checks are separate: `docs/MESSY_TRANSCRIPTS.md` covers
the owner's written sentences and `docs/EVAL_RESULTS.md` covers simulated ones.
