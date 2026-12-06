"""Read-back planning.

Only non-green fields are read back, ordered by how much a mistake would cost and
then by lowest confidence, capped at four per visit. The cap is product
behaviour, not tuning: a worker will not sit through ten questions.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from app.engine import reasons
from app.engine.confidence import ScoredField

READBACK_CAP = 4

# Lower rank is read back first. A wrong blood pressure matters more than a wrong
# village name, and a wrong name matters more than a wrong symptom list.
RISK_ORDER: dict[str, int] = {
    "bp": 0,
    "blood_sugar": 1,
    "next_visit": 2,
    "weight_kg": 3,
    "baby_age_days": 4,
    "pregnancy_weeks": 5,
    "pregnancy_months": 6,
    "name": 7,
    "village": 8,
    "visit_type": 9,
    "conditions": 10,
    "symptoms": 11,
}


@dataclass(frozen=True)
class ReadbackItem:
    """One question to ask the worker."""

    field: str
    prompt_hinglish: str
    prompt_en: str
    priority: int
    # PROD-1: why this field is being asked. Shown on screen; spoken only on tap.
    why_hinglish: str = ""
    why_en: str = ""
    # PROD-4: only a missing-condition ask can be declined with a reason.
    skippable: bool = False


def risk_rank(field_name: str) -> int:
    return RISK_ORDER.get(field_name, len(RISK_ORDER))


def _symptoms_text(value: Any) -> str:
    if isinstance(value, list | tuple):
        return ", ".join(str(code) for code in value)
    return str(value)


def prompt_hinglish(field: ScoredField) -> str:
    name, value, display = field.name, field.value, field.display
    if name == "bp":
        return f"BP {value['sys']} by {value['dia']}, sahi hai?"
    if name == "weight_kg":
        return f"Vajan {display} kilo, sahi hai?"
    if name == "blood_sugar":
        return f"Sugar {display}, sahi hai?"
    if name == "conditions":
        return f"Purani bimari {display}, sahi hai?"
    if name == "name":
        return f"Naam {display}, sahi hai?"
    if name == "village":
        return f"Gaon {display}, sahi hai?"
    if name == "pregnancy_months":
        return f"{display} mahine, sahi hai?"
    if name == "pregnancy_weeks":
        return f"{display} hafte, sahi hai?"
    if name == "baby_age_days":
        return f"{display} din ka bachcha, sahi hai?"
    if name == "next_visit":
        return f"Agli visit {display}, sahi hai?"
    if name == "symptoms":
        return f"Symptoms {_symptoms_text(value)}, sahi hai?"
    return f"{display}, sahi hai?"


def prompt_english(field: ScoredField) -> str:
    name, value, display = field.name, field.value, field.display
    if name == "bp":
        return f"Was the blood pressure {value['sys']} over {value['dia']}?"
    if name == "weight_kg":
        return f"Was the weight {display} kilos?"
    if name == "blood_sugar":
        return f"Was the blood sugar {display}?"
    if name == "conditions":
        return f"Known conditions: {display}. Is that right?"
    if name == "name":
        return f"Is the name {display}?"
    if name == "village":
        return f"Is the village {display}?"
    if name == "pregnancy_months":
        return f"Is she {display} months pregnant?"
    if name == "pregnancy_weeks":
        return f"Is she {display} weeks pregnant?"
    if name == "baby_age_days":
        return f"Is the baby {display} days old?"
    if name == "next_visit":
        return f"Is the next visit {display}?"
    if name == "symptoms":
        return f"Were the symptoms {_symptoms_text(value)}?"
    return f"Is {display} correct?"


def plan_readbacks(
    fields: Sequence[ScoredField], cap: int = READBACK_CAP
) -> list[ReadbackItem]:
    """Non-green fields, riskiest first, at most `cap`."""
    pending = [field for field in fields if field.needs_readback]
    pending.sort(key=lambda field: (risk_rank(field.name), field.confidence))

    items: list[ReadbackItem] = []
    for index, field in enumerate(pending[:cap]):
        hinglish, english = reasons.why(field.reasons)
        items.append(
            ReadbackItem(
                field=field.name,
                prompt_hinglish=prompt_hinglish(field),
                prompt_en=prompt_english(field),
                priority=index + 1,
                why_hinglish=hinglish,
                why_en=english,
            )
        )
    return items
