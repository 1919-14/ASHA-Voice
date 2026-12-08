"""Read-back planning.

Only non-green fields are read back, ordered by how much a mistake would cost and
then by lowest confidence, capped at four per visit. The cap is product
behaviour, not tuning: a worker will not sit through ten questions.
"""

from __future__ import annotations

import os
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from app.engine import calibration, config, reasons
from app.engine.confidence import ScoredField
from app.nlp import field_specs, measurements

READBACK_CAP = 4

# Lower rank is read back first. A wrong blood pressure matters more than a wrong
# village name, and a wrong name matters more than a wrong symptom list.
RISK_ORDER: dict[str, int] = {
    "bp": 0,
    "blood_sugar": 1,
    "hb_level": 2,
    "temp_c": 2,
    "temp_f": 2,
    "breathing_rate": 3,
    "respiratory_rate": 3,
    "cord_condition": 3,
    "baby_weight_kg": 3,
    "next_visit": 4,
    "weight_kg": 5,
    "baby_age_days": 5,
    "pregnancy_weeks": 6,
    "pregnancy_months": 6,
    "lmp_date": 7,
    "anc_visit_no": 8,
    "ifa_tablets": 9,
    "tt_dose": 9,
    "breastfeeding": 9,
    "vaccines_given": 9,
    "cough_days": 10,
    "referred_to": 10,
    "name": 11,
    "guardian_name": 11,
    "tola_address": 11,
    "village": 12,
    "phone": 12,
    "visit_type": 13,
    "conditions": 14,
    "symptoms": 15,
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
    # POL-4: a green field sampled for a random audit. Presented identically.
    audit: bool = False
    # OPEN-1: "open_issue_followup" when this asks about an illness still open
    # from an earlier visit.
    reason: str | None = None


def risk_rank(field_name: str) -> int:
    return RISK_ORDER.get(field_name, len(RISK_ORDER))


def harm_weight(field_name: str) -> float:
    """What a silent mistake in this field costs. A clinician assumption."""
    return config.HARM_WEIGHTS.get(
        field_name,
        field_specs.harm_weight(field_name) or config.DEFAULT_HARM,
    )


def expected_harm(field: ScoredField) -> float:
    """(1 - P(correct)) * harm: the cost of not asking about this field."""
    probability = (
        calibration.prob_correct(field.name, field.confidence)
        if calibration.available()
        else field.confidence
    )
    return (1.0 - probability) * harm_weight(field.name)


def planner_mode() -> str:
    """PLANNER=threshold|expected_harm, defaulting to the measured winner."""
    mode = os.environ.get("PLANNER", "").strip().lower()
    return mode if mode in {"threshold", "expected_harm"} else config.DEFAULT_PLANNER


def _symptoms_text(value: Any) -> str:
    if isinstance(value, list | tuple):
        return ", ".join(str(code) for code in value)
    return str(value)


def prompt_hinglish(field: ScoredField) -> str:
    name, value, display = field.name, field.value, field.display
    measured = measurements.prompt(name, "hinglish", display)
    if measured is not None:
        return measured
    specified = field_specs.prompt(name, "hinglish", display)
    if specified is not None:
        return specified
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
    measured = measurements.prompt(name, "en", display)
    if measured is not None:
        return measured
    specified = field_specs.prompt(name, "en", display)
    if specified is not None:
        return specified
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
    fields: Sequence[ScoredField],
    cap: int = READBACK_CAP,
    mode: str | None = None,
) -> list[ReadbackItem]:
    """Non-green fields, riskiest first, at most `cap`.

    `threshold` is the original risk-ordered gate. `expected_harm` ranks by
    (1 - P(correct)) * harm and drops asks below a tuned threshold, while every
    red field is still asked so it cannot be saved unconfirmed.
    """
    pending = [field for field in fields if field.needs_readback]
    chosen_mode = mode or planner_mode()
    if chosen_mode == "expected_harm":
        scored = [(expected_harm(field), field) for field in pending]
        kept = [
            (score, field)
            for score, field in scored
            if score >= config.HARM_THRESHOLD or field.status == config.STATUS_RED
        ]
        kept.sort(key=lambda item: (-item[0], item[1].confidence))
        pending = [field for _score, field in kept]
    else:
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
