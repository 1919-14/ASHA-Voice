"""Write the one-page HOD brief from the result files.

    python -m eval.hod_brief

Nothing in `docs/HOD_BRIEF.md` is typed by hand: every figure is parsed out of
`docs/EVAL_RESULTS.md`, `docs/NLP_RESULTS.md` and `docs/MESSY_TRANSCRIPTS.md`, and
the script fails loudly if a pattern it expects disappears, so a stale brief
cannot survive a re-run of the evaluation.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

DOCS = Path(__file__).resolve().parents[2] / "docs"
FIXTURES = (
    Path(__file__).resolve().parent.parent
    / "tests"
    / "fixtures"
    / "messy_transcripts.json"
)


def _pct(value: str) -> str:
    """Table cells already carry "%"; drop it so the template controls the unit."""
    return value[:-1] if value.endswith("%") else value


def _read(name: str) -> str:
    path = DOCS / name
    if not path.exists():
        raise SystemExit(f"{path} is missing; run the eval scripts first")
    return path.read_text(encoding="utf-8")


def _must(pattern: str, text: str, what: str) -> re.Match[str]:
    match = re.search(pattern, text, re.DOTALL)
    if match is None:
        raise SystemExit(f"could not find {what}; the result file changed")
    return match


def _all_row(section: str) -> list[str]:
    for line in section.splitlines():
        if line.startswith("| all |"):
            return [cell.strip() for cell in line.strip("|").split("|")]
    raise SystemExit("no 'all' row in the system table")


def numbers() -> dict[str, str]:
    evaluation = _read("EVAL_RESULTS.md")
    nlp = _read("NLP_RESULTS.md")
    messy = _read("MESSY_TRANSCRIPTS.md")

    plain = evaluation.split("## System A", 1)[1].split("## System B", 1)[0]
    gate = evaluation.split("## System B", 1)[1].split("## System C", 1)[0]
    read_all = evaluation.split("## System C", 1)[1].split("## Did it meet", 1)[0]

    plain_row, gate_row, read_row = _all_row(plain), _all_row(gate), _all_row(read_all)

    coverage = _must(
        r"shipped gate reads back \*\*([\d.]+)\*\* fields per visit and leaves\n"
        r"\*\*([\d.]+)%\*\* of fields silently wrong \(95% CI ([\d.]+)%–([\d.]+)%\)",
        evaluation,
        "the risk-coverage conclusion",
    )
    budget = _must(
        r"\| 4 \| ([\d.]+)% \| ([\d.]+)% \|",
        evaluation,
        "the four-read-back risk-coverage row",
    )
    danger = _must(
        r"Danger recall at least 90%: \*\*([\d.]+)%\*\* on (\d+) scripted",
        evaluation,
        "danger recall",
    )
    dataset = _must(
        r"Dataset: (\d+) scripted(?:, track-aware)? Hinglish utterances",
        evaluation,
        "dataset size",
    )

    recovery = _must(
        r"Recovery rate on the generated set: \*\*([\d.]+) percent \((\d+) of (\d+)\)\*\*",
        nlp,
        "the FIX-1 recovery rate",
    )
    fuzzy = _must(
        r"\| A fuzzy \| ([\d.]+)% \| ([\d.]+)% \|", nlp, "the fuzzy ablation row"
    )
    ngram = _must(
        r"\| C ngram \| ([\d.]+)% \| ([\d.]+)% \|",
        nlp,
        "the n-gram ablation row",
    )
    variants = _must(r"Generated variants: (\d+) queries", nlp, "the variant count")
    negatives = _must(r"Negative set: (\d+)", nlp, "the negative count")

    messy_cases = _must(
        r"Rules: \*\*(\d+)/(\d+)\*\* cases fully correct",
        messy,
        "the transcript result",
    )

    fixtures = len(json.loads(FIXTURES.read_text(encoding="utf-8"))) if FIXTURES.exists() else 0

    return {
        "plain_silent": _pct(plain_row[1]),
        "plain_accuracy": _pct(plain_row[3]),
        "gate_silent": _pct(gate_row[1]),
        "gate_accuracy": _pct(gate_row[3]),
        "gate_recall": _pct(gate_row[4]),
        "gate_readbacks": gate_row[6],
        "gate_over_cap": gate_row[7],
        "readall_silent": _pct(read_row[1]),
        "readall_accuracy": _pct(read_row[3]),
        "readall_readbacks": read_row[6],
        "readall_over_cap": read_row[7],
        "coverage_readbacks": coverage.group(1),
        "coverage_error": coverage.group(2),
        "coverage_low": coverage.group(3),
        "coverage_high": coverage.group(4),
        "budget_random": _pct(budget.group(1)),
        "budget_lowest": _pct(budget.group(2)),
        "danger": _pct(danger.group(1)),
        "danger_cases": danger.group(2),
        "dataset": dataset.group(1),
        "recovery": recovery.group(1),
        "recovered": recovery.group(2),
        "recovered_of": recovery.group(3),
        "fuzzy_accuracy": _pct(fuzzy.group(1)),
        "fuzzy_false": _pct(fuzzy.group(2)),
        "ngram_accuracy": _pct(ngram.group(1)),
        "ngram_false": _pct(ngram.group(2)),
        "variants": variants.group(1),
        "negatives": negatives.group(1),
        "messy_ok": messy_cases.group(1),
        "messy_total": messy_cases.group(2),
        "fixtures": str(fixtures),
    }


def _table(n: dict[str, str]) -> str:
    rows = [
        (
            "Selective verification beats plain dictation and is cheaper than "
            "reading back everything",
            f"silent error {n['gate_silent']}% against {n['plain_silent']}% plain, "
            f"at {n['gate_readbacks']} read-backs per visit (read-all: "
            f"{n['readall_silent']}% at {n['readall_readbacks']}, "
            f"{n['readall_over_cap']} of visits over the cap)",
            "`docs/EVAL_RESULTS.md`, simulated test split",
        ),
        (
            "Accuracy after the read-backs",
            f"{n['gate_accuracy']}% from {n['plain_accuracy']}% before",
            "`docs/EVAL_RESULTS.md`",
        ),
        (
            "Calibration is reported honestly, with an interval",
            f"gate leaves {n['coverage_error']}% residual silent error at "
            f"{n['coverage_readbacks']} read-backs, 95% CI {n['coverage_low']}%"
            f"-{n['coverage_high']}%; lowest-confidence-first at budget four "
            f"reaches {n['budget_lowest']}% against {n['budget_random']}% random",
            "`docs/EVAL_RESULTS.md`, `docs/figs/risk_coverage.svg`",
        ),
        (
            "Danger rules fire on the saved values",
            f"{n['danger']}% recall on {n['danger_cases']} scripted danger cases",
            "`docs/EVAL_RESULTS.md`",
        ),
        (
            "Names survive how people actually speak them (titles, kin, "
            "visit context)",
            f"{n['recovered']} of {n['recovered_of']} generated named cases, "
            "no title or kin word taken as a patient",
            "`docs/NLP_RESULTS.md`, `backend/tests/test_person_names.py`",
        ),
        (
            "Spelling and script variation no longer defeats matching",
            f"{n['fuzzy_accuracy']}% -> {n['ngram_accuracy']}% on "
            f"{n['variants']} generated variants, {n['ngram_false']}% false "
            f"matches on {n['negatives']} negatives",
            "`docs/NLP_RESULTS.md`, `backend/eval/nlp_variants.py`",
        ),
        (
            "The owner's real sentences",
            f"{n['messy_ok']}/{n['messy_total']} fully correct, rules only "
            "(no key)",
            "`docs/MESSY_TRANSCRIPTS.md`",
        ),
        (
            "Regressions are pinned",
            f"{n['fixtures']} messy transcripts and {n['dataset']} simulated "
            "utterances in the suite",
            "`backend/tests/fixtures/`, `docs/EVAL_RESULTS.md`",
        ),
    ]
    header = "| Contribution | Result | Source of the number |\n|---|---|---|"
    return "\n".join([header, *(f"| {a} | {b} | {c} |" for a, b, c in rows)])


def render(n: dict[str, str]) -> str:
    return f"""# HOD brief: ASHA-Voice

Generated by `cd backend && python -m eval.hod_brief`. Every figure is read out of
the result files named in the last column; re-running the evaluation and this
script updates the page.

## The problem

An ASHA speaks a visit into her phone: a name, a village, a blood pressure, a
symptom, a weight. Speech recognition gets some of it wrong, and asking her to
confirm everything would cost more attention than the visit saves. The question is
not "how good is the recogniser" but **which fields must a busy worker verify, so
that what is saved is safe, within four questions**.

## What we built

A confidence gate over extracted fields. Fields the engine is sure of are saved;
fields it is not sure of are read back in Hinglish, most dangerous first, capped at
four per visit. Disagreement between the rules and the model is never silent: the
field turns amber and is read back.

## Contributions, each with its number

{_table(n)}

## What is simulated, and what that means

- Recognition errors are **simulated**: a seeded generator corrupts numerals,
  swaps names and villages and mixes scripts. These are not measurements of a real
  recogniser in a real clinic.
- Worker behaviour is simulated: a read-back is assumed to be corrected 9 times in
  10, which is an assumption, not an observation.
- The lexicon is a demo list of names and villages; matching is measured against
  it, not against a district's population.
- The dataset is {n["dataset"]} scripted utterances. The intervals reflect that
  size and say so instead of hiding it.

## Areas worth verifying next

- Real audio in a clinic: does the recogniser's confidence behave the way the
  simulation assumes? This is the one that would change the threshold.
- Worker attention in the field: is four questions the right cap, and is 4 s per
  read-back close to the real cost?
- Dialect coverage beyond Hinglish and the demo lexicon (Bhojpuri, Awadhi, local
  place names).
- The optional model path with a key: the brief reports rules-only numbers; the
  model path is exercised by tests, not by this evaluation.

## Reproduce

```
cd backend
python -m eval.run             # docs/EVAL_RESULTS.md
python -m eval.risk_coverage   # the coverage table and figure
python -m eval.nlp_variants    # the matching ablation
python -m eval.messy           # the real-style transcripts
python -m eval.hod_brief       # this page
python -m pytest -q
```
"""


def main() -> None:
    page = render(numbers())
    (DOCS / "HOD_BRIEF.md").write_text(page, encoding="utf-8", newline="\n")
    print(page)


if __name__ == "__main__":
    main()
