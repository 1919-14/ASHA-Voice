"""Score BENCH-1 recordings: word error rate and field agreement.

    python tools/benchmark/score.py tools/benchmark/recordings.csv
    python tools/benchmark/score.py recordings.csv --out results.json

Expected columns: id, reference, hypothesis, expect_json, and optionally pred_json.
`expect_json` is in the generated script. `pred_json` is what the app extracted; when
it is absent, field agreement is reported as not measured, never as zero.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path

SCALARS = ("name", "village", "pregnancy_months", "baby_age_days")


def tokens(text: str) -> list[str]:
    cleaned = re.sub(r"[^\w\s]", " ", text.lower(), flags=re.UNICODE)
    return cleaned.split()


def edit_distance(reference: list[str], hypothesis: list[str]) -> int:
    previous = list(range(len(hypothesis) + 1))
    for row, ref_word in enumerate(reference, start=1):
        current = [row]
        for column, hyp_word in enumerate(hypothesis, start=1):
            current.append(
                min(
                    previous[column] + 1,
                    current[column - 1] + 1,
                    previous[column - 1] + (ref_word != hyp_word),
                )
            )
        previous = current
    return previous[-1]


def flatten(value: dict) -> dict[str, object]:
    flat: dict[str, object] = {}
    for key in SCALARS:
        if key in value:
            flat[key] = value[key]
    bp = value.get("bp")
    if isinstance(bp, dict):
        flat["bp"] = (bp.get("sys"), bp.get("dia"))
    symptoms = value.get("symptoms")
    if isinstance(symptoms, list):
        flat["symptoms"] = frozenset(symptoms)
    return flat


def score(rows: list[dict[str, str]]) -> dict:
    reference_words = hypothesis_words = errors = 0
    field_hits = field_total = 0
    per_row = []
    for row in rows:
        ref, hyp = tokens(row["reference"]), tokens(row["hypothesis"])
        distance = edit_distance(ref, hyp)
        reference_words += len(ref)
        hypothesis_words += len(hyp)
        errors += distance
        row_result = {
            "id": row["id"],
            "wer": distance / len(ref) if ref else 0.0,
            "reference_words": len(ref),
            "hypothesis_words": len(hyp),
        }
        if row.get("expect_json") and row.get("pred_json"):
            expected = flatten(json.loads(row["expect_json"]))
            predicted = flatten(json.loads(row["pred_json"]))
            for key, value in expected.items():
                field_total += 1
                field_hits += int(predicted.get(key) == value)
            row_result["fields"] = {
                key: predicted.get(key) == value for key, value in expected.items()
            }
        per_row.append(row_result)
    return {
        "utterances": len(rows),
        "reference_words": reference_words,
        "hypothesis_words": hypothesis_words,
        "errors": errors,
        "wer": errors / reference_words if reference_words else None,
        "field_accuracy": field_hits / field_total if field_total else None,
        "fields_measured": field_total,
        "only_scored_if_pred_json_present": True,
        "per_row": per_row,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    try:
        with args.csv.open(encoding="utf-8-sig", newline="") as handle:
            rows = [row for row in csv.DictReader(handle) if row.get("reference")]
    except (OSError, KeyError) as error:
        print(f"cannot read {args.csv}: {error}", file=sys.stderr)
        return 2
    if not rows:
        print("no rows with a reference transcript", file=sys.stderr)
        return 2

    result = score(rows)
    if result["wer"] is None:
        print("no reference words to score", file=sys.stderr)
        return 2
    print(f"utterances: {result['utterances']}")
    print(f"WER: {result['wer'] * 100:.1f}% ({result['errors']}/{result['reference_words']} words)")
    if result["field_accuracy"] is None:
        print("field accuracy: not measured (no pred_json column)")
    else:
        print(
            f"field accuracy: {result['field_accuracy'] * 100:.1f}% "
            f"({result['fields_measured']} fields)"
        )
    if args.out:
        args.out.write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
