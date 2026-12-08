"""Run the evaluation and write `docs/EVAL_RESULTS.md`.

    python -m eval.run

Three systems on the same simulated audio:

    A plain      accept the extraction, no read-back  (stand-in for plain dictation)
    B gate       read back the non-green fields, cap 4  (this product)
    C read-all   read back every extracted field        (shows the cost of over-asking)

Thresholds are tuned on the development half only, frozen, then the test half is run
once. Every assumption is printed with the tables.
"""

from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from app.api.extract import extract_response
from app.engine import config
from app.engine.rules import evaluate_danger
from app.nlp.router import classify
from app.schemas import ExtractRequest
from eval.build_dataset import SEED, Example, build, by_split
from eval.perturb import NOISE_LEVELS, perturb
from eval.report import SECONDS_PER_READBACK, SUPPLY_PROBABILITY, render
from eval.router_cases import ROUTER_CASES

TODAY = date(2026, 11, 29)
SYSTEMS = ("A_plain", "B_gate", "C_readall")
NUMERIC_FIELDS = ("bp", "pregnancy_months", "baby_age_days", "weight_kg")
GRID = (0.78, 0.82, 0.85, 0.88, 0.92)

# The contract exposes two noise levels. "medium" is simulated with the noisy
# threshold, so the API value is mapped while the report keeps three bands.
API_NOISE = {"low": "low", "medium": "high", "high": "high"}

MISSING = object()


def _same(left: Any, right: Any) -> bool:
    if left is MISSING or right is MISSING:
        return False
    if isinstance(right, dict) and isinstance(left, dict):
        return left == right
    if isinstance(right, list) and isinstance(left, list):
        return sorted(map(str, left)) == sorted(map(str, right))
    if isinstance(right, int | float) and isinstance(left, int | float):
        return float(left) == float(right)
    return str(left).strip().lower() == str(right).strip().lower()


@dataclass
class VisitResult:
    system: str
    noise: str
    kind: str
    track: str = "GENERAL"
    fields: int = 0
    wrong_before: int = 0
    wrong_after: int = 0
    silent: int = 0
    flagged: int = 0
    flagged_wrong: int = 0
    readbacks: int = 0
    numeric_fields: int = 0
    numeric_wrong_before: int = 0
    numeric_wrong_after: int = 0
    danger_expected: bool = False
    danger_raised: bool = False


def _extract(
    example: Example,
    noise: str,
    rng: random.Random,
    supply_rng: random.Random,
    system: str,
) -> VisitResult:
    perturbed = perturb(example, noise, rng)

    response = extract_response(
        ExtractRequest(
            transcript=perturbed.text,
            alternatives=list(perturbed.alternatives),
            asr_confidence=perturbed.asr_confidence,
            lang="hinglish",
            noise_level=API_NOISE[noise],  # type: ignore[arg-type]
            today=TODAY,
        )
    )

    extracted = {item.name: item.value for item in response.fields}

    if system == "A_plain":
        plan: list[str] = []
    elif system == "B_gate":
        plan = [item.field for item in response.readback_plan]
    else:
        plan = [item.name for item in response.fields]

    final = dict(extracted)
    for name in plan:
        wrong = not _same(extracted.get(name, MISSING), example.truth.get(name, MISSING))
        # A wrong value is supplied by the worker with probability 0.9.
        if wrong and name in example.truth and supply_rng.random() < SUPPLY_PROBABILITY:
            final[name] = example.truth[name]

    result = VisitResult(
        system=system, noise=noise, kind=example.kind, track=example.track
    )
    result.danger_expected = example.danger_expected
    # The rules are judged on the values the visit would be saved with, after any
    # correction, not on the values as first heard (#116).
    confirmed = {name: final.get(name, MISSING) for name in example.truth}
    confirmed = {name: value for name, value in confirmed.items() if value is not MISSING}
    result.danger_raised = bool(evaluate_danger(confirmed, response.meta.visit_kind))

    for name, truth_value in example.truth.items():
        result.fields += 1
        before_wrong = not _same(extracted.get(name, MISSING), truth_value)
        after_wrong = not _same(final.get(name, MISSING), truth_value)

        if name in NUMERIC_FIELDS:
            result.numeric_fields += 1
            result.numeric_wrong_before += int(before_wrong)
            result.numeric_wrong_after += int(after_wrong)

        if before_wrong:
            result.wrong_before += 1
        if after_wrong:
            result.wrong_after += 1
            if name not in plan:
                result.silent += 1

        if name in plan:
            result.flagged += 1
            if before_wrong:
                result.flagged_wrong += 1

    result.readbacks = len(plan)
    return result


def _rate(numerator: int, denominator: int) -> float:
    return round(numerator / denominator, 4) if denominator else 0.0


def _core_metrics(results: list[VisitResult]) -> dict[str, Any]:
    fields = sum(item.fields for item in results)
    visits = len(results)
    readbacks = sum(item.readbacks for item in results)
    danger_cases = [item for item in results if item.danger_expected]

    return {
        "visits": visits,
        "fields": fields,
        "silent_error_rate": _rate(sum(item.silent for item in results), fields),
        "accuracy_before": _rate(fields - sum(item.wrong_before for item in results), fields),
        "accuracy_after": _rate(fields - sum(item.wrong_after for item in results), fields),
        "numeric_accuracy_before": _rate(
            sum(item.numeric_fields for item in results)
            - sum(item.numeric_wrong_before for item in results),
            sum(item.numeric_fields for item in results),
        ),
        "numeric_accuracy_after": _rate(
            sum(item.numeric_fields for item in results)
            - sum(item.numeric_wrong_after for item in results),
            sum(item.numeric_fields for item in results),
        ),
        "flag_recall": _rate(
            sum(item.flagged_wrong for item in results),
            sum(item.wrong_before for item in results),
        ),
        "flag_precision": _rate(
            sum(item.flagged_wrong for item in results),
            sum(item.flagged for item in results),
        ),
        "readbacks_per_visit": round(readbacks / visits, 2) if visits else 0.0,
        "share_over_cap": _rate(sum(1 for item in results if item.readbacks > 4), visits),
        "extra_seconds_per_visit": round(
            SECONDS_PER_READBACK * readbacks / visits, 1
        )
        if visits
        else 0.0,
        "danger_recall": _rate(
            sum(1 for item in danger_cases if item.danger_raised), len(danger_cases)
        ),
        "danger_cases": len(danger_cases),
    }


def aggregate(results: list[VisitResult]) -> dict[str, Any]:
    """Overall metrics plus the same arithmetic split by expected care track."""
    summary = _core_metrics(results)
    summary["by_track"] = {
        track: _core_metrics([item for item in results if item.track == track])
        for track in ("ANC", "HBNC", "GENERAL")
    }
    return summary


def router_accuracy() -> dict[str, Any]:
    """Run the fixed router set and keep the mistakes visible per expected track."""
    rows: dict[str, dict[str, int]] = {
        track: {"cases": 0, "correct": 0} for track in ("ANC", "HBNC", "GENERAL")
    }
    mistakes: list[str] = []
    for text, expected in ROUTER_CASES:
        predicted = classify(text).track
        rows[expected]["cases"] += 1
        if predicted == expected:
            rows[expected]["correct"] += 1
        else:
            mistakes.append(f"{expected} -> {predicted}: {text}")

    total = len(ROUTER_CASES)
    correct = sum(row["correct"] for row in rows.values())
    return {
        "cases": total,
        "correct": correct,
        "accuracy": _rate(correct, total),
        "by_track": {
            track: {
                **row,
                "accuracy": _rate(row["correct"], row["cases"]),
            }
            for track, row in rows.items()
        },
        "mistakes": mistakes,
    }


def _run_split(examples: list[Example], seed: int) -> dict[str, dict[str, Any]]:
    """Every system on every noise level, in a fixed order so the numbers repeat."""
    table: dict[str, dict[str, Any]] = {}

    for system in SYSTEMS:
        rng = random.Random(seed)
        supply_rng = random.Random(seed + 1)
        collected: dict[str, list[VisitResult]] = {noise: [] for noise in NOISE_LEVELS}

        for noise in NOISE_LEVELS:
            for example in examples:
                collected[noise].append(
                    _extract(example, noise, rng, supply_rng, system)
                )

        table[system] = {
            noise: aggregate(collected[noise]) for noise in NOISE_LEVELS
        }
        table[system]["all"] = aggregate(
            [item for noise in NOISE_LEVELS for item in collected[noise]]
        )

    return table


def _apply_thresholds(green: float) -> None:
    config.GREEN_THRESHOLD = green  # type: ignore[misc]
    config.NOISY_GREEN_THRESHOLD = min(0.97, round(green + 0.07, 2))  # type: ignore[misc]


def tune(dev: list[Example]) -> tuple[float, list[tuple[float, float, float]]]:
    """Pick the green threshold on the development half only."""
    original_green = config.GREEN_THRESHOLD
    original_noisy = config.NOISY_GREEN_THRESHOLD
    rows: list[tuple[float, float, float]] = []

    try:
        for green in GRID:
            _apply_thresholds(green)
            table = _run_split(dev, SEED)["B_gate"]["all"]
            rows.append(
                (
                    green,
                    table["silent_error_rate"],
                    table["readbacks_per_visit"],
                )
            )
    finally:
        config.GREEN_THRESHOLD = original_green  # type: ignore[misc]
        config.NOISY_GREEN_THRESHOLD = original_noisy  # type: ignore[misc]

    best = min(rows, key=lambda row: (row[1], row[2]))
    return best[0], rows


def main() -> None:
    examples = build()
    dev = by_split(examples, "dev")
    test = by_split(examples, "test")

    tuned, grid_rows = tune(dev)
    _apply_thresholds(tuned)

    test_table = _run_split(test, SEED + 100)
    markdown = render(
        tuned,
        grid_rows,
        test_table,
        seed=SEED,
        router=router_accuracy(),
    )

    print(markdown)

    # The repo's docs directory, when running inside a checkout. In the container
    # only `app` and `eval` exist, and stdout is the result.
    docs = Path(__file__).resolve().parents[2] / "docs"
    if docs.is_dir():
        target = docs / "EVAL_RESULTS.md"
        target.write_text(markdown, encoding="utf-8")
        print(f"\nwritten to {target}")
    else:
        print("\nnot inside a checkout; the tables above are the result")


if __name__ == "__main__":
    main()
