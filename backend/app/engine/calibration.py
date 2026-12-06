"""The calibrated probability that a field is correct.

The engine's confidence is a weighted score, not a probability. `eval.calibration`
fits an isotonic mapping on the development split and writes
`app/data/calibration.json`; this module applies it.

If the file is missing the raw score is returned unchanged, so the product behaves
exactly as before the mapping existed. Status thresholds stay on the raw score: the
mapping is reported, not used to move the green line (D-026).
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "calibration.json"

GROUP_OF = {
    "bp": "bp",
    "weight_kg": "number",
    "pregnancy_months": "number",
    "pregnancy_weeks": "number",
    "baby_age_days": "number",
    "name": "text",
    "village": "text",
    "symptoms": "text",
    "visit_type": "text",
    "next_visit": "text",
}


def group_for(field_name: str) -> str:
    return GROUP_OF.get(field_name, "text")


def interpolate(points: list[list[float]], value: float) -> float:
    """Piecewise-linear lookup on sorted [raw, probability] breakpoints."""
    if not points:
        return value
    if value <= points[0][0]:
        return points[0][1]
    if value >= points[-1][0]:
        return points[-1][1]
    for (left_x, left_y), (right_x, right_y) in zip(points, points[1:], strict=True):
        if left_x <= value <= right_x:
            if right_x == left_x:
                return right_y
            weight = (value - left_x) / (right_x - left_x)
            return left_y + weight * (right_y - left_y)
    return points[-1][1]


@lru_cache(maxsize=1)
def _mapping() -> dict[str, list[list[float]]] | None:
    if not DATA.exists():
        return None
    try:
        payload = json.loads(DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    groups = payload.get("groups")
    if not isinstance(groups, dict) or not groups.get("global"):
        return None
    return {
        str(name): [[float(x), float(y)] for x, y in points]
        for name, points in groups.items()
        if isinstance(points, list) and points
    }


def available() -> bool:
    return _mapping() is not None


def prob_correct(field_name: str, confidence: float) -> float:
    """Probability the field is right. Falls back to the raw score."""
    mapping = _mapping()
    if mapping is None:
        return confidence
    points = mapping.get(group_for(field_name)) or mapping.get("global")
    if not points:
        return confidence
    return max(0.0, min(1.0, interpolate(points, confidence)))
