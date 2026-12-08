"""Plausibility checks and danger-sign rules, both loaded from JSON.

Plausibility answers "could a person have this value". Danger rules answer "does
this combination of findings mean someone should consider referral". The second
question is clinical, so every alert is returned with
`reviewed_by_clinician: false` and wording that assists rather than diagnoses.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.nlp import field_specs, measurements

RULES_DIR = Path(__file__).resolve().parent.parent / "rules"


@dataclass(frozen=True)
class DangerAlert:
    """One matched danger rule, carrying the exact spoken text from the contract."""

    rule_id: str
    message_hinglish: str
    message_en: str
    matched_fields: tuple[str, ...]
    reviewed_by_clinician: bool = False


def _load_json(name: str) -> object:
    return json.loads((RULES_DIR / name).read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def plausibility_rules() -> dict[str, dict[str, Any]]:
    raw = _load_json("plausibility.json")
    assert isinstance(raw, dict)
    return {str(key): dict(value) for key, value in raw.items()}


@lru_cache(maxsize=1)
def danger_rules() -> tuple[dict[str, Any], ...]:
    raw = _load_json("danger_rules.json")
    assert isinstance(raw, dict)
    return tuple(dict(rule) for rule in raw["rules"])


@lru_cache(maxsize=1)
def danger_rules_reviewed() -> bool:
    raw = _load_json("danger_rules.json")
    assert isinstance(raw, dict)
    return bool(raw.get("reviewed_by_clinician", False))


# --- plausibility -----------------------------------------------------------


def _in_range(value: float, low: float, high: float) -> bool:
    return low <= value <= high


def _bp_plausible(value: Any, rule: Mapping[str, Any]) -> bool:
    if not isinstance(value, dict):
        return False
    systolic = value.get("sys")
    diastolic = value.get("dia")
    if not isinstance(systolic, int | float) or not isinstance(diastolic, int | float):
        return False
    if not _in_range(systolic, rule["sys_min"], rule["sys_max"]):
        return False
    if not _in_range(diastolic, rule["dia_min"], rule["dia_max"]):
        return False
    return not (rule.get("require_sys_gt_dia", True) and systolic <= diastolic)


def is_plausible(name: str, value: Any, today: date) -> bool:
    """Could this value occur in a real visit?

    Unknown fields are accepted: this layer rejects nonsense, it does not police
    fields it has no range for. Configured measurements carry their own range.
    """
    measured = measurements.is_plausible(name, value)
    if measured is not None:
        return measured
    specified = field_specs.is_plausible(name, value, today)
    if specified is not None:
        return specified
    rules = plausibility_rules()
    rule = rules.get(name)
    if rule is None:
        return True

    if name == "bp":
        return _bp_plausible(value, rule)

    if name == "next_visit":
        if not isinstance(value, str):
            return False
        try:
            scheduled = date.fromisoformat(value)
        except ValueError:
            return False
        return scheduled >= today if rule.get("not_in_past", True) else True

    if not isinstance(value, int | float) or isinstance(value, bool):
        return False
    return _in_range(value, rule["min"], rule["max"])


# --- danger rules -----------------------------------------------------------


def _bp_high(bp: Any) -> bool:
    if not isinstance(bp, dict):
        return False
    systolic = bp.get("sys", 0)
    diastolic = bp.get("dia", 0)
    return systolic >= 140 or diastolic >= 90


# Machine-readable test names from the JSON map to functions here. Adding a rule
# in JSON that names an unknown test fails loudly at evaluation time rather than
# silently never firing.
_TESTERS: dict[str, Callable[[Any], bool]] = {
    "sys_gte_140_or_dia_gte_90": _bp_high,
}


def _condition_holds(condition: Mapping[str, Any], fields: Mapping[str, Any]) -> bool:
    field_name = str(condition.get("field", ""))
    if field_name not in fields:
        return False
    value = fields[field_name]

    if "contains" in condition:
        target = condition["contains"]
        if isinstance(value, list | tuple):
            return target in value
        return value == target

    test_name = condition.get("test")
    if test_name is None:
        return False
    tester = _TESTERS.get(str(test_name))
    if tester is None:
        raise KeyError(f"danger rule references an unknown test: {test_name}")
    return tester(value)


def evaluate_danger(
    fields: Mapping[str, Any], visit_kind: str
) -> list[DangerAlert]:
    """Every danger rule whose context and conditions match.

    A rule with no context applies to any visit kind.
    """
    alerts: list[DangerAlert] = []
    for rule in danger_rules():
        context = rule.get("context")
        if context is not None and context != visit_kind:
            continue
        conditions = rule.get("all", [])
        if not conditions or not all(_condition_holds(c, fields) for c in conditions):
            continue
        matched = tuple(
            dict.fromkeys(str(condition["field"]) for condition in conditions)
        )
        alerts.append(
            DangerAlert(
                rule_id=str(rule["id"]),
                message_hinglish=str(rule["message_hinglish"]),
                message_en=str(rule["message_en"]),
                matched_fields=matched,
                reviewed_by_clinician=danger_rules_reviewed(),
            )
        )
    return alerts
