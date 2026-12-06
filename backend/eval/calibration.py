"""Isotonic calibration of the confidence score, fitted on the development half.

    python -m eval.calibration

The engine's confidence is a weighted score, not a probability: a field with 0.85
is not right 85 times out of 100. Pool-adjacent-violators makes it one, per field
type, using only the development split; the test split is then scored once with the
frozen mapping, so the reported ECE is not measured on the data it was fitted to.

The mapping is written to `backend/app/data/calibration.json`; the engine loads it
and falls back to the raw score when the file is absent. Thresholds are unchanged:
the status still comes from the raw score, and the calibrated probability is
reported alongside it (D-026).

Every number below is generated; nothing is typed by hand.
"""

from __future__ import annotations

import json
import random
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from app.api.extract import extract_response
from app.engine import calibration as runtime
from app.schemas import ExtractRequest
from eval.build_dataset import SEED, Example, build, by_split
from eval.perturb import NOISE_LEVELS, perturb

TODAY = date(2026, 11, 29)
BINS = 10
MIN_GROUP_SAMPLES = 25
API_NOISE = {"low": "low", "medium": "high", "high": "high"}
MISSING = object()

TARGET = Path(__file__).resolve().parent.parent / "app" / "data" / "calibration.json"


@dataclass(frozen=True)
class Point:
    confidence: float
    correct: bool
    group: str


def _same(left: object, right: object) -> bool:
    if left is MISSING or right is MISSING:
        return False
    if isinstance(right, dict) and isinstance(left, dict):
        return left == right
    if isinstance(right, list) and isinstance(left, list):
        return sorted(map(str, left)) == sorted(map(str, right))
    if isinstance(right, int | float) and isinstance(left, int | float):
        return float(left) == float(right)
    return str(left).strip().lower() == str(right).strip().lower()


def collect(split: str) -> list[Point]:
    examples: list[Example] = by_split(build(), split)
    points: list[Point] = []

    for noise in NOISE_LEVELS:
        for index, example in enumerate(examples):
            perturbed = perturb(example, noise, random.Random(SEED + index))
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
            for item in response.fields:
                points.append(
                    Point(
                        confidence=float(item.confidence),
                        correct=_same(item.value, example.truth.get(item.name, MISSING)),
                        group=runtime.group_for(item.name),
                    )
                )
    return points


def _pav(pairs: Sequence[tuple[float, float, int]]) -> list[list[float]]:
    """Pool adjacent violators on (score, successes, weight), weighted.

    Returns breakpoints as [[raw, probability], ...] with non-decreasing
    probabilities. Ties in the raw score are merged before pooling so the function
    stays a function.
    """
    ordered = sorted(pairs)
    blocks: list[list[float]] = []  # [sum_y, sum_w, count]
    for score, successes, weight in ordered:
        blocks.append([successes, float(weight), 1.0, score, score])
        while len(blocks) > 1:
            previous, current = blocks[-2], blocks[-1]
            if previous[0] / previous[1] <= current[0] / current[1]:
                break
            blocks[-2:] = [
                [
                    previous[0] + current[0],
                    previous[1] + current[1],
                    previous[2] + current[2],
                    previous[3],
                    current[4],
                ]
            ]

    points: list[list[float]] = []
    for successes, weight, _count, _low, _high in blocks:
        probability = successes / weight if weight else 0.0
        raw = _low
        if not points or points[-1][1] != probability:
            points.append([round(raw, 4), round(probability, 4)])
    return points


def fit(points: Iterable[Point]) -> dict[str, list[list[float]]]:
    groups: dict[str, list[tuple[float, float, int]]] = {}
    overall: list[tuple[float, float, int]] = []
    for point in points:
        entry = (point.confidence, 1.0 if point.correct else 0.0, 1)
        groups.setdefault(point.group, []).append(entry)
        overall.append(entry)

    fitted: dict[str, list[list[float]]] = {}
    for group, entries in groups.items():
        if len(entries) >= MIN_GROUP_SAMPLES:
            fitted[group] = _pav(entries)
    fitted["global"] = _pav(overall)
    return fitted


def ece(points: Sequence[Point], mapping: dict[str, list[list[float]]] | None) -> float:
    """Expected calibration error with `BINS` equal-width bins over the mapping's output."""
    if not points:
        return 0.0
    totals = [0] * BINS
    correct = [0.0] * BINS
    confidence = [0.0] * BINS
    for point in points:
        curve = None if mapping is None else mapping.get(point.group) or mapping["global"]
        value = (
            point.confidence
            if curve is None
            else runtime.interpolate(curve, point.confidence)
        )
        index = min(BINS - 1, max(0, int(value * BINS)))
        totals[index] += 1
        correct[index] += 1.0 if point.correct else 0.0
        confidence[index] += value
    error = 0.0
    total = len(points)
    for index in range(BINS):
        if totals[index]:
            error += totals[index] / total * abs(
                correct[index] / totals[index] - confidence[index] / totals[index]
            )
    return error


def reliability(points: Sequence[Point], mapping: dict[str, list[list[float]]]) -> list[str]:
    lines = ["| bin | n | mean raw | mean calibrated | observed correct |", "|---|---|---|---|---|"]
    for index in range(BINS):
        bucket = [
            point
            for point in points
            if min(BINS - 1, max(0, int(point.confidence * BINS))) == index
        ]
        if not bucket:
            continue
        raw = sum(point.confidence for point in bucket) / len(bucket)
        calibrated = sum(
            runtime.interpolate(mapping.get(point.group) or mapping["global"], point.confidence)
            for point in bucket
        ) / len(bucket)
        observed = sum(1 for point in bucket if point.correct) / len(bucket)
        lines.append(
            f"| {index / BINS:.1f}-{(index + 1) / BINS:.1f} | {len(bucket)} | {raw:.3f} "
            f"| {calibrated:.3f} | {observed:.3f} |"
        )
    return lines


def main() -> None:
    dev = collect("dev")
    test = collect("test")
    fitted = fit(dev)

    before = ece(test, None)
    after = ece(test, fitted)

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(
        json.dumps(
            {
                "version": 1,
                "fitted_on": "dev",
                "bins": BINS,
                "groups": fitted,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
        newline="\n",
    )

    table = [
        "## Calibration (isotonic, fitted on dev)",
        "",
        f"Development points: {len(dev)}. Test points: {len(test)}.",
        "Pool adjacent violators per field type; groups with fewer than",
        f"{MIN_GROUP_SAMPLES} points use the global mapping. Status thresholds are",
        "unchanged: the calibrated probability is reported next to the raw score.",
        "",
        "| ECE on test | value |",
        "|---|---|",
        f"| raw confidence | {before * 100:.2f}% |",
        f"| calibrated | {after * 100:.2f}% |",
        "",
        "Reliability on the test split, raw bins:",
        "",
        *reliability(test, fitted),
        "",
        "Reproduce: `cd backend && python -m eval.calibration`.",
        "",
    ]
    markdown = "\n".join(table)
    print(markdown)

    docs = Path(__file__).resolve().parents[2] / "docs"
    if docs.is_dir():
        target = docs / "EVAL_RESULTS.md"
        text = target.read_text(encoding="utf-8") if target.exists() else "# Evaluation\n"
        begin, end = "<!-- calibration:begin -->", "<!-- calibration:end -->"
        block = f"{begin}\n{markdown}{end}\n"
        if begin in text and end in text:
            head, rest = text.split(begin, 1)
            _old, tail = rest.split(end, 1)
            text = head + block + tail
        else:
            text = text.rstrip() + "\n\n" + block
        target.write_text(text, encoding="utf-8", newline="\n")
        print(f"written to {target} and {TARGET}")


if __name__ == "__main__":
    main()
