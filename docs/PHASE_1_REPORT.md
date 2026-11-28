# Phase 1 report: language core

**Status:** complete. Backend only, no endpoints, as the phase specifies.

## Acceptance

### A1.1 `pytest` passes with at least 60 new tests

```
$ cd backend && ../.venv/Scripts/python.exe -m pytest -q
149 passed, 1 skipped, 1 warning in 0.73s
```

Phase 0 ended with 3 tests, so this phase added **146 new tests**, well past the 60
required. The single skip is deliberate: `test_real_transcripts_never_crash_the_extractor`
skips while the real Chrome fixture is empty, and its skip message names human task H-1.

```
$ cd backend && ../.venv/Scripts/python.exe -m ruff check .
All checks passed!
```

### A1.2 Samples a, b, c extract exactly the expected fields

Asserted as full dictionary equality, so an invented extra field fails the test:

```
a: {name: Sunita, village: Rampur, pregnancy_months: 7, bp: {sys: 150, dia: 100},
    symptoms: [headache]}
b: {name: Meena, baby_age_days: 10, symptoms: [not_feeding, fever]}
c: {name: Kavita, pregnancy_months: 6, bp: {sys: 120, dia: 80}, weight_kg: 55.0}
```

Visit kind is inferred correctly: a is `antenatal`, b is `newborn`, c is `antenatal`.
None of the three invents a `visit_type` field.

### A1.3 No network access; no LLM calls

Every lexicon is a JSON file under `backend/app/data/`; fuzzy matching is `rapidfuzz`,
a local C extension. There is no HTTP client in the language core, no model file, and
no key. The tests run offline.

## What was built

| Task | Outcome |
|---|---|
| T1.1 | `backend/app/data/`: the four seeds copied byte-for-byte, plus `devanagari.json` and `visit_types.json` |
| T1.2 | `nlp/numbers.py`: Roman Hindi, English, ASCII digits, Devanagari digits and words, composites, four fractions |
| T1.3 | Devanagari mappings in a data file, not in code |
| T1.4 | `nlp/normalizer.py`: canonical form plus a change log |
| T1.5 | `nlp/lexicon.py`: fuzzy matching at the spec's 0.8 threshold, symptom codes, visit kinds |
| T1.6 | `nlp/extractor.py`: all ten fields, `strict`/`loose` match types, `today`-relative dates |
| T1.7 | 146 tests, table driven |
| T1.8 | `tests/fixtures/real_chrome_transcripts.json` plus a test that skips honestly |

Plus `nlp/patterns.py`, which exists because of a real bug (below).

## The bug worth recording

`\b` in Python does not treat Devanagari vowel signs as word characters. The trailing
`ी` in `बीपी` is category Mn, so a `\b` after it finds a boundary between two non-word
characters and refuses to match. Every `\b`-terminated Devanagari pattern silently
failed:

```
बीपी 150/100      -> no strict BP match (fell through to the loose pattern)
7 महीने            -> no pregnancy_months at all
सर दर्द            -> symptom matched only because a separate lookup ran first
```

The Latin equivalents had always worked, which is exactly the failure mode this product
is built to prevent: a number that quietly does not arrive. Fixed in `nlp/patterns.py`
with lookarounds over an explicit `[a-z0-9\u0900-\u097f]` class, now used by both the
extractor and the symptom replacer, with Devanagari cases pinned in the suite.

## Behaviour chosen deliberately

- **`visit_type` only when named.** "7 mahine" is a context word, not a field. The
  inferred kind goes to `meta.visit_kind` in Phase 2.
- **Unknown names are not guessed.** A token must clear the 0.8 fuzzy bar, so
  "Namaste, kya haal hai" produces no name. Names outside the 30-name demo list are
  dropped rather than captured; that is a real coverage limit and it is in the README.
- **Unknown villages are kept, unscored.** The word after "gaon" is almost certainly a
  place name, so it is kept with score 0.0 and read back instead of discarded.
- **The 0.8 threshold was not lowered.** Measured misses (`rampoor` 76.9, `suneeta`
  76.9, `mina` 66.7) are rejected, become low-confidence loose matches, and get read
  back. Lowering the bar would have made the demo look better and the product worse.

## Known limitations carried into Phase 2

- Name and village recall is bounded by the demo lists.
- English two-word compounds ("fifty five") are not merged into 55.
- `devanagari.json` is written by a non-native speaker. A wrong entry yields a wrong
  number silently, which makes H-2 the highest-value human review in the project.
- No real Chrome transcripts exist yet, so the fixture test is skipped, not passed.

## Docker note

The api image copies `app/` only, so the new data files ship automatically. Nothing in
this phase changed the image contract, and the Docker CI job stayed green.
