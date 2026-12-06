"""POL-4: randomized audits of fields the engine accepted.

A small, seeded sample of green fields is read back anyway. The worker sees the
same question card as any other read-back; `audit: true` only lets the client count
what happened. The estimate this produces is an audit of accepted fields, not a
claim that every accepted field was checked.

The Wilson interval is written here rather than imported: it is four lines, and a
dependency for four lines would be the wrong trade.
"""

from __future__ import annotations

import hashlib
import math
import random
from collections.abc import Iterable, Sequence
from typing import Any

from app.engine.confidence import ScoredField

AUDIT_RATE = 0.05
WILSON_Z = 1.96
DRIFT_MIN_AUDITS = 20
DRIFT_MARGIN = 0.05


def stable_seed(*parts: object) -> int:
    """A repeatable seed: the same visit gets the same audit decision."""
    payload = "|".join(str(part) for part in parts).encode("utf-8")
    return int.from_bytes(hashlib.sha256(payload).digest()[:8], "big")


def choose(
    fields: Sequence[ScoredField], seed: int, rate: float = AUDIT_RATE
) -> ScoredField | None:
    """Pick one green field for an audit, or none. Never a non-green field."""
    greens = [field for field in fields if field.status == "green"]
    if not greens:
        return None
    rng = random.Random(seed)
    if rng.random() >= rate:
        return None
    return greens[rng.randrange(len(greens))]


def wilson(errors: int, sample: int, z: float = WILSON_Z) -> tuple[float | None, float | None]:
    """95% Wilson score interval for a proportion. `(None, None)` with no sample."""
    if sample <= 0:
        return None, None
    p = errors / sample
    denominator = 1 + z * z / sample
    centre = (p + z * z / (2 * sample)) / denominator
    margin = (
        z
        * math.sqrt(p * (1 - p) / sample + z * z / (4 * sample * sample))
        / denominator
    )
    return max(0.0, centre - margin), min(1.0, centre + margin)


def _counts(record: dict[str, Any]) -> tuple[int, int]:
    stats = record.get("stats") or {}
    try:
        return int(stats.get("audits", 0)), int(stats.get("audit_errors", 0))
    except (TypeError, ValueError):
        return 0, 0


def report(records: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """Audit totals, the Wilson interval and a simple recent-drift flag."""
    rows = list(records)
    audits = errors = 0
    for record in rows:
        record_audits, record_errors = _counts(record)
        audits += record_audits
        errors += record_errors

    rate = errors / audits if audits else None
    low, high = wilson(errors, audits)

    recent = sorted(rows, key=lambda record: str(record.get("saved_at", "")))[-50:]
    recent_audits = sum(_counts(record)[0] for record in recent)
    recent_errors = sum(_counts(record)[1] for record in recent)
    recent_rate = recent_errors / recent_audits if recent_audits else None
    drift = bool(
        recent_audits >= DRIFT_MIN_AUDITS
        and recent_rate is not None
        and rate is not None
        and recent_rate > rate + DRIFT_MARGIN
    )

    return {
        "audits": audits,
        "audit_errors": errors,
        "estimated_error_rate": rate,
        "wilson_low": low,
        "wilson_high": high,
        "sample_size": audits,
        "recent_sample_size": recent_audits,
        "drift": drift,
    }
