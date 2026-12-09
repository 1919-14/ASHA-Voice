"""Score history extraction on the gold set, rules-only or with the semantic tier.

Recall and precision are computed per field over codes, not per sentence, so one
missed condition in a three-condition note is not hidden by two correct ones.

Usage:
    python scripts/eval_history.py                 # rules only
    GLINER_URL=... GLINER_API_KEY=... python scripts/eval_history.py
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import time
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.api.extract import extract_response  # noqa: E402
from app.schemas import ExtractRequest  # noqa: E402

SET_PATH = Path(__file__).resolve().parent.parent / "backend" / "eval" / "history_set.json"
FIELDS = ("conditions", "procedures", "medications")
TODAY = date(2026, 12, 6)


def _pct(values: list[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(round(fraction * (len(ordered) - 1))))]


def _field_value(response: object, name: str) -> object:
    for field in response.fields:  # type: ignore[attr-defined]
        if field.name == name:
            return field.value
    return None


def main() -> int:
    cases = json.loads(SET_PATH.read_text(encoding="utf-8"))
    hits = {name: 0 for name in FIELDS}
    gold_total = {name: 0 for name in FIELDS}
    predicted_total = {name: 0 for name in FIELDS}
    names_hit = 0
    names_total = 0
    latencies: list[float] = []
    statuses: dict[str, int] = {}
    conflicts = 0

    for case in cases:
        started = time.perf_counter()
        response = extract_response(
            ExtractRequest(
                transcript=case["text"], lang="hinglish", asr_confidence=0.9, today=TODAY
            )
        )
        latencies.append((time.perf_counter() - started) * 1000)

        meta = response.meta
        statuses[meta.gliner_status] = statuses.get(meta.gliner_status, 0) + 1
        conflicts += meta.gliner_conflicts

        gold = case["gold"]
        for name in FIELDS:
            expected = {str(code) for code in gold.get(name) or []}
            actual = {str(code) for code in (_field_value(response, name) or [])}
            gold_total[name] += len(expected)
            predicted_total[name] += len(actual)
            hits[name] += len(expected & actual)

        expected_name = gold.get("name")
        if expected_name is not None:
            names_total += 1
            actual_name = _field_value(response, "name")
            if actual_name is not None and str(actual_name).casefold() == str(
                expected_name
            ).casefold():
                names_hit += 1

    mode = "rules+gliner" if os.getenv("GLINER_URL") else "rules"
    report = {
        "mode": mode,
        "cases": len(cases),
        "conditions": {
            "recall": round(hits["conditions"] / gold_total["conditions"], 3),
            "precision": round(hits["conditions"] / predicted_total["conditions"], 3),
        },
        "procedures": {
            "recall": round(hits["procedures"] / gold_total["procedures"], 3),
            "precision": round(hits["procedures"] / predicted_total["procedures"], 3),
        },
        "medications": {
            "recall": round(hits["medications"] / gold_total["medications"], 3),
            "precision": round(hits["medications"] / predicted_total["medications"], 3),
        },
        "name_accuracy": round(names_hit / names_total, 3) if names_total else None,
        "conflicts": conflicts,
        "gliner_status": statuses,
        "latency_p50_ms": round(statistics.median(latencies), 1),
        "latency_p95_ms": round(_pct(latencies, 0.95), 1),
    }
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
