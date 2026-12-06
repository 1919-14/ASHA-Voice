"""Cross-visit consistency checks (PROD-2).

These compare today's visit with the same patient's last saved visit. They are
**not** danger rules and never diagnostic: a change is a reason to look, not a
finding. Nothing here can raise an alert; a notice is shown next to the field and
the worker decides.

The prior visit is only used when it is plausibly the same patient: the normalised
name and the phonetic village key must agree on whatever both sides have. A
mismatch returns no notices rather than comparing two different people.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any

from app.nlp.phonetic import phonetic_key

# Clinician assumptions, not measurements. A change smaller than these is within
# the noise of a home reading and would only teach the worker to dismiss notices.
BP_SYS_DELTA = 30
BP_DIA_DELTA = 20
PREGNANCY_MONTH_JUMP = 3
BABY_AGE_TOLERANCE_DAYS = 30


@dataclass(frozen=True)
class Notice:
    field: str
    code: str
    previous: str
    current: str
    message_hinglish: str
    message_en: str


def _norm(value: Any) -> str:
    return " ".join(str(value).strip().lower().split())


def same_patient(extracted: dict[str, Any], prior: dict[str, Any]) -> bool:
    """Both sides must agree on every identity field they both have."""
    checked = 0
    current_name, prior_name = extracted.get("name"), prior.get("name")
    if current_name and prior_name:
        checked += 1
        if _norm(current_name) != _norm(prior_name):
            return False

    current_village, prior_village = extracted.get("village"), prior.get("village")
    if current_village and prior_village:
        checked += 1
        if phonetic_key(str(current_village)) != phonetic_key(str(prior_village)):
            return False

    return checked > 0


def _bp(value: Any) -> tuple[float, float] | None:
    if isinstance(value, dict) and "sys" in value and "dia" in value:
        return float(value["sys"]), float(value["dia"])
    return None


def notices(
    extracted: dict[str, Any], prior: dict[str, Any], today: date
) -> list[Notice]:
    """Every consistency check that fired, in a fixed order."""
    if not same_patient(extracted, prior):
        return []

    found: list[Notice] = []
    prior_date = prior.get("date")

    current_bp, previous_bp = _bp(extracted.get("bp")), _bp(prior.get("bp"))
    if current_bp and previous_bp:
        sys_delta = abs(current_bp[0] - previous_bp[0])
        dia_delta = abs(current_bp[1] - previous_bp[1])
        if sys_delta >= BP_SYS_DELTA or dia_delta >= BP_DIA_DELTA:
            found.append(
                Notice(
                    field="bp",
                    code="trend_bp_change",
                    previous=f"{previous_bp[0]:.0f}/{previous_bp[1]:.0f}",
                    current=f"{current_bp[0]:.0f}/{current_bp[1]:.0f}",
                    message_hinglish=(
                        f"Pichhli visit se BP {previous_bp[0]:.0f}/{previous_bp[1]:.0f} se "
                        f"{current_bp[0]:.0f}/{current_bp[1]:.0f} hua hai. Confirm karein."
                    ),
                    message_en=(
                        f"Blood pressure changed from {previous_bp[0]:.0f}/{previous_bp[1]:.0f} "
                        f"to {current_bp[0]:.0f}/{current_bp[1]:.0f} since the last visit. "
                        "Please confirm."
                    ),
                )
            )

    current_months, previous_months = (
        extracted.get("pregnancy_months"),
        prior.get("pregnancy_months"),
    )
    if isinstance(current_months, int | float) and isinstance(previous_months, int | float):
        if current_months < previous_months:
            found.append(
                Notice(
                    field="pregnancy_months",
                    code="trend_pregnancy_decrease",
                    previous=f"{previous_months}",
                    current=f"{current_months}",
                    message_hinglish=(
                        f"Pregnancy {previous_months} mahine se {current_months} mahine "
                        "dikh rahi hai. Tareekh confirm karein."
                    ),
                    message_en=(
                        f"Pregnancy went from {previous_months} to {current_months} months. "
                        "Please confirm the dates."
                    ),
                )
            )
        elif current_months - previous_months > PREGNANCY_MONTH_JUMP:
            found.append(
                Notice(
                    field="pregnancy_months",
                    code="trend_pregnancy_jump",
                    previous=f"{previous_months}",
                    current=f"{current_months}",
                    message_hinglish=(
                        f"Pregnancy {previous_months} se {current_months} mahine ho gayi hai. "
                        "Tareekh confirm karein."
                    ),
                    message_en=(
                        f"Pregnancy jumped from {previous_months} to {current_months} months. "
                        "Please confirm the dates."
                    ),
                )
            )

    current_age, previous_age = (
        extracted.get("baby_age_days"),
        prior.get("baby_age_days"),
    )
    if (
        isinstance(current_age, int | float)
        and isinstance(previous_age, int | float)
        and isinstance(prior_date, date)
    ):
        expected = (today - prior_date).days + float(previous_age)
        if abs(float(current_age) - expected) > BABY_AGE_TOLERANCE_DAYS:
            found.append(
                Notice(
                    field="baby_age_days",
                    code="trend_baby_age",
                    previous=f"{expected:.0f}",
                    current=f"{current_age:.0f}",
                    message_hinglish=(
                        f"Bachche ki umar {current_age:.0f} din hai; pichhli visit ke hisaab se "
                        f"{expected:.0f} din honi chahiye. Confirm karein."
                    ),
                    message_en=(
                        f"The baby is {current_age:.0f} days old; from the last visit it should "
                        f"be {expected:.0f} days. Please confirm."
                    ),
                )
            )

    return found
