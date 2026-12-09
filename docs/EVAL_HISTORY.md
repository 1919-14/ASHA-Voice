# History extraction evaluation

Set: `backend/eval/history_set.json`, 50 utterances, hand-authored with gold codes
for `conditions`, `procedures`, `medications` and `name`. Harness:
`scripts/eval_history.py`. Metrics are micro-averaged over codes, so one missed
condition in a three-condition note is not hidden by the other two.

The set covers Hinglish, Devanagari, ASR spelling (`desease`), no punctuation,
multiple conditions in one sentence, procedures with medicines, a transplant, and
ten negatives that must produce nothing.

## Results (2026-12-10)

| Mode | Conditions R / P | Procedures R / P | Medicines R / P | Name | Conflicts | p50 latency |
|---|---|---|---|---|---|---|
| rules | 1.00 / 1.00 | 1.00 / 1.00 | 1.00 / 1.00 | 1.00 | 0 | 1.6 ms |
| rules + GLiNER | 1.00 / 1.00 | 1.00 / 1.00 | 1.00 / 1.00 | 1.00 | 2 | 438.8 ms |

p95 in the semantic mode is 489.7 ms; the rules mode is 3.3 ms. The semantic mode
called the Space for all 50 cases (`gliner_status: ok` 50/50).

## What this actually says

**The semantic tier did not improve accuracy on this set, and costs about 437 ms
per visit.** Two conflicts were detected and left on the rule value (no LLM key
was configured for the run). That is an honest negative result: on conditions,
procedures and medicines the rules already cover this vocabulary completely.

It is also not a fair test of GLiNER's value. Every code in the set is one the
rules already know, which is precisely the case where a semantic extractor has
nothing to add. A fair test needs conditions outside the pattern table —
chikungunya, dengue, COPD, bipolar disorder, thalassemia — where the rules return
nothing and a multilingual encoder can still read the span.

## Bugs this evaluation found and fixed

- `mujhe dama hai` produced nothing: `dama` was missing from the asthma pattern,
  so a Hindi word the rules claimed to support was not actually matched.
- `mujhe malaria nahi hai` gained `malaria` from the semantic tier: the Space
  reads spans, not negation. A proposal is now filtered against
  `negated_conditions()` before it can fill the field.

Both were real defects that an anecdotal demo would not have caught.

## Decision

- Ship `0.3.0` with the tier **disabled by default** (`GLINER_ENABLED=off` unless
  a URL and key are set). The measured data does not justify putting 440 ms in
  front of every visit for zero accuracy gain.
- Keep the tier, the eval harness and the switch, because the next step is a set
  of out-of-vocabulary conditions where it can show value. Until that number
  exists, no one may claim the semantic tier improves extraction.

## Limits

- Gold labels were written by the team, not reviewed by a clinician; the set is
  illustrative, like the clinical rules (`reviewed_by_clinician: false`).
- 50 sentences is enough to catch a class of bug, not enough for a confidence
  interval.
- The two modes were run minutes apart on the same machine, rules-only locally
  and semantic mode over the network, so the latency gap includes the proxy.
