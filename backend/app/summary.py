"""A short, readable summary of one visit.

The template always runs, so every record gets a summary even with no key. When a
model is configured its two sentences replace the template, and the record says
which engine wrote it. Nothing in a summary is clinical advice.
"""

from __future__ import annotations

from typing import Any

SYMPTOM_HINGLISH = {
    "headache": "sar dard",
    "fever": "bukhar",
    "not_feeding": "doodh nahi pee raha",
    "bleeding": "khoon",
    "fast_breathing": "saans tez",
    "vomiting": "ulti",
    "swelling": "sujan",
    "dizziness": "chakkar",
}

KIND_LABEL = {
    "antenatal": "antenatal",
    "newborn": "newborn",
    "immunisation": "immunisation",
    "general": "general",
}


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def local_summary(fields: dict[str, Any], visit_kind: str = "general") -> str:
    """Two sentences from the confirmed values. Deterministic and offline."""
    name = _text(fields.get("name")) or "Patient"
    village = _text(fields.get("village"))
    kind = KIND_LABEL.get(visit_kind, visit_kind or "general")

    headline = f"{name} — {kind} visit"
    if village:
        headline += f", {village}"
    headline += "."

    facts: list[str] = []
    bp = fields.get("bp")
    if isinstance(bp, dict) and "sys" in bp and "dia" in bp:
        facts.append(f"BP {bp['sys']}/{bp['dia']}")

    months = fields.get("pregnancy_months")
    if isinstance(months, int | float):
        facts.append(f"{_text(months)} months pregnant")

    weeks = fields.get("pregnancy_weeks")
    if isinstance(weeks, int | float):
        facts.append(f"{_text(weeks)} weeks pregnant")

    days = fields.get("baby_age_days")
    if isinstance(days, int | float):
        facts.append(f"baby {_text(days)} days old")

    weight = fields.get("weight_kg")
    if isinstance(weight, int | float):
        facts.append(f"weight {_text(weight)} kg")

    symptoms = fields.get("symptoms")
    if isinstance(symptoms, list) and symptoms:
        named = [SYMPTOM_HINGLISH.get(str(code), str(code)) for code in symptoms]
        facts.append("symptoms: " + ", ".join(named))

    next_visit = fields.get("next_visit")
    if isinstance(next_visit, str) and next_visit:
        facts.append(f"next visit {next_visit}")

    if not facts:
        return headline + " No measurements were recorded."

    return headline + " " + "; ".join(facts) + "."
