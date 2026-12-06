# NLP results

Every table here is produced by code in this repository. Each one names the seed,
the dataset size, the assumptions and the command that reproduces it. Numbers in
this file are not typed by hand: the test `test_reported_rate_is_the_one_written_down`
fails if the figure below stops matching the code.

## FIX-1: honorifics, kin words and visit-context names

Problem. Real speech produced these failures:

| Spoken | Returned before the fix | Why |
|---|---|---|
| `hum sunita ji ke ghar pe hai` | `Ji` | the token before the relation word was taken as the name |
| `sunita devi ke ghar me hai` | `Devi` | same, with a surname suffix |
| `ramesh bhai ki wife ka BP 130 by 90` | `Bhai` | same, with a kin phrase behind it |
| `sunita didi ke ghar pe hu` | `Didi` | same, with a title |

What changed. Titles are dropped from the display name, surname suffixes stay
(`Sunita Devi`), and a kin phrase returns no name at all: `ramesh bhai ki wife`
now returns `meta.kin_reference = {"head": "Ramesh", "relation": "wife"}` and the
planner asks for the patient's name inside the cap of four. Name matching below the
0.9 fuzzy score keeps the spoken words instead of substituting a demo name; that is
what stopped `rukhsana` (0.80 against `Sapna`) from inventing a patient.

### Checked cases

| Set | Sentences | Result | Notes |
|---|---|---|---|
| Hand-written table (`backend/tests/test_person_names.py`, `CASES`) | 63 | all pass | Roman and Devanagari, the four failures, double titles, title at the start, kin phrases, visit context |
| Seeded adversarial generator | 2000 (seed 7) | 1675/1675 named cases recovered, 325/325 kin cases returned no name | templates over names x titles x kin x visit context x leading fillers |

Recovery rate on the generated set: **100.0 percent (1675 of 1675)**. No generated
sentence returned a title, kin role or function word as the patient name.

Reproduce:

```
cd backend
python -m pytest tests/test_person_names.py -q
```

What this number does and does not mean. The generator draws from the same handful
of sentence templates the fix was written for, so 100 percent here measures
template coverage, not real speech. The hand-written table is the harder set. Real
captured transcripts from the owner belong in `FIX-4`'s fixture file, and the rate
on those will be reported separately when they exist.
