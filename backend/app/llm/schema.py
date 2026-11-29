"""Strict parsing of an LLM's JSON.

The transcript is untrusted input to a third-party model, so the output is
untrusted too: only known field names survive, every value is coerced and checked
here, and anything that fails is dropped instead of being shown to a health
worker. Plausibility is checked again later by the same rules as a typed value.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict, ValidationError, field_validator

from app.nlp import lexicon

CONTRACT_FIELDS = (
    "name",
    "village",
    "visit_type",
    "pregnancy_months",
    "pregnancy_weeks",
    "baby_age_days",
    "bp",
    "weight_kg",
    "symptoms",
    "next_visit",
)


class LlmBp(BaseModel):
    model_config = ConfigDict(extra="ignore")

    sys: int
    dia: int


class LlmExtraction(BaseModel):
    """The shape asked for in the prompt. All fields are optional by design."""

    model_config = ConfigDict(extra="ignore")

    name: str | None = None
    village: str | None = None
    visit_type: str | None = None
    pregnancy_months: int | None = None
    pregnancy_weeks: int | None = None
    baby_age_days: int | None = None
    bp: LlmBp | None = None
    weight_kg: float | None = None
    symptoms: list[str] | None = None
    next_visit: str | None = None

    @field_validator("symptoms")
    @classmethod
    def _known_codes_only(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        known = set(lexicon.canonical_symptoms())
        kept = [str(code) for code in value if str(code) in known]
        return kept

    @field_validator("name", "village", "visit_type")
    @classmethod
    def _clean_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


def _integer(value: object) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str):
        text = value.strip()
        if text.isdigit():
            return int(text)
    return None


def _number(value: object) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int | float):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip())
        except ValueError:
            return None
    return None


def parse_extraction(payload: object, today: date) -> dict[str, object]:
    """Validated values, field by field.

    A malformed field is dropped without losing the fields that did parse: one bad
    symptom code must not throw away a correct blood pressure.
    """
    if not isinstance(payload, dict):
        return {}

    values: dict[str, object] = {}
    for name in ("name", "village", "visit_type"):
        raw = payload.get(name)
        if not isinstance(raw, str) or not raw.strip():
            continue
        try:
            parsed = LlmExtraction.model_validate({name: raw.strip()})
        except ValidationError:
            continue
        cleaned = getattr(parsed, name)
        if cleaned is not None:
            values[name] = cleaned

    for name in ("pregnancy_months", "pregnancy_weeks", "baby_age_days"):
        number = _integer(payload.get(name))
        if number is not None:
            values[name] = number

    weight = _number(payload.get("weight_kg"))
    if weight is not None:
        values["weight_kg"] = weight

    bp = payload.get("bp")
    if isinstance(bp, dict):
        systolic = _integer(bp.get("sys"))
        diastolic = _integer(bp.get("dia"))
        if systolic is not None and diastolic is not None:
            # A worker who says "80/140" means 140 over 80. The model usually
            # copies the words; without this the model contradicts the rules on
            # the same sentence and pushes a correct value to red.
            if systolic < diastolic:
                systolic, diastolic = diastolic, systolic
            values["bp"] = {"sys": systolic, "dia": diastolic}

    symptoms = payload.get("symptoms")
    if isinstance(symptoms, list):
        try:
            parsed_symptoms = LlmExtraction.model_validate(
                {"symptoms": [str(code) for code in symptoms]}
            ).symptoms
        except ValidationError:
            parsed_symptoms = None
        if parsed_symptoms:
            values["symptoms"] = parsed_symptoms

    next_visit = payload.get("next_visit")
    if isinstance(next_visit, str):
        try:
            when = date.fromisoformat(next_visit.strip())
        except ValueError:
            when = None
        if when is not None and when >= today:
            values["next_visit"] = when.isoformat()

    return {
        name: value
        for name, value in values.items()
        if name in CONTRACT_FIELDS
    }


def parse_message_content(content: Any, today: date) -> dict[str, object]:
    """Parse the assistant message, which should be a JSON object as text."""
    import json

    if not isinstance(content, str):
        return {}
    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    try:
        payload = json.loads(text)
    except (ValueError, TypeError):
        return {}
    return parse_extraction(payload, today)
