"""Per-field confidence and status.

The browser gives an utterance-level confidence and, sometimes, alternative
transcripts. It never gives per-word confidence, so the score here is built from
what is actually available:

    base       = 0.35*asr + 0.25*match + 0.20*agreement + 0.20*lexicon
    confidence = clamp(base * numeral_penalty * validity, 0, 1)

Each term is recorded as a reason, so a read-back can say why it is asking.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from app.engine import config
from app.nlp import measurements
from app.nlp.extractor import FieldCandidate, extract
from app.nlp.numbers import render_number

ValidityCheck = Callable[[str, Any], bool]

NUMERIC_FIELDS = frozenset(
    {
        "pregnancy_months",
        "pregnancy_weeks",
        "baby_age_days",
        "bp",
        "weight_kg",
        "next_visit",
    }
)


@dataclass(frozen=True)
class ScoredField:
    """One field, scored and ready for the API response."""

    name: str
    value: Any
    display: str
    confidence: float
    status: str
    reasons: tuple[str, ...] = ()
    match_type: str = "strict"

    @property
    def needs_readback(self) -> bool:
        return self.status != config.STATUS_GREEN


def display_value(name: str, value: Any) -> str:
    """How a value is shown and spoken."""
    measured = measurements.display_value(name, value)
    if measured is not None:
        return measured
    if name == "bp":
        return f"{value['sys']}/{value['dia']}"
    if name == "temp_f":
        return f"{value}°F"
    if name in {"symptoms", "vaccines_given"}:
        return ", ".join(str(code) for code in value)
    if name == "procedures":
        labels = {
            "angioplasty": "Angioplasty",
            "bypass": "Bypass",
            "stent": "Stent",
            "dialysis": "Dialysis",
            "cesarean": "C-section",
            "hysterectomy": "Hysterectomy",
            "transplant": "Transplant",
            "surgery": "Operation",
        }
        return ", ".join(labels.get(str(code), str(code)) for code in value)
    if name == "medications":
        labels = {
            "metformin": "Metformin",
            "insulin": "Insulin",
            "amlodipine": "Amlodipine",
            "atenolol": "Atenolol",
            "levothyroxine": "Thyroxine",
            "iron_folic": "Iron tablet",
            "aspirin": "Aspirin",
            "statin": "Statin",
        }
        return ", ".join(labels.get(str(code), str(code)) for code in value)
    if name == "conditions":
        labels = {
            "diabetes": "Sugar",
            "hypertension": "BP",
            "thyroid": "Thyroid",
            "stroke": "Stroke",
            "heart_attack": "Heart attack",
            "heart_disease": "Heart disease",
            "malaria": "Malaria",
            "typhoid": "Typhoid",
            "tuberculosis": "TB",
            "asthma": "Asthma",
            "epilepsy": "Mirgi",
            "anemia": "Khoon ki kami",
            "ckd": "Kidney disease",
            "arthritis": "Gathiya",
            "cancer": "Cancer",
        }
        return ", ".join(labels.get(str(code), str(code)) for code in value)
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, int | float):
        return render_number(float(value))
    return str(value)


def _same_value(left: Any, right: Any) -> bool:
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(
            _same_value(left[key], right[key]) for key in left
        )
    if isinstance(left, list) and isinstance(right, list):
        return left == right
    if isinstance(left, int | float) and isinstance(right, int | float):
        return abs(float(left) - float(right)) < 1e-9
    return left == right


def agreement_score(
    candidate: FieldCandidate,
    alternatives: Sequence[str],
    today: date,
) -> tuple[float, tuple[str, ...]]:
    """Fraction of alternative transcripts that yield the same value.

    With no alternatives the score is 1.0 but a reason says so, because 1.0 here
    means "no evidence either way", not "every engine agreed".
    """
    if not alternatives:
        return 1.0, ("single_asr_alternative",)

    matches = 0
    for alternative in alternatives:
        other = extract(alternative, today).candidates.get(candidate.name)
        if other is not None and _same_value(other.value, candidate.value):
            matches += 1

    score = matches / len(alternatives)
    reasons: tuple[str, ...] = () if score == 1.0 else ("alternatives_disagree",)
    return score, reasons


def green_threshold(field_name: str, noise_level: str) -> float:
    """Green bar for this field and noise level."""
    threshold = (
        config.NOISY_GREEN_THRESHOLD
        if noise_level == "high"
        else config.GREEN_THRESHOLD
    )
    floor = config.NEVER_GREEN_BELOW.get(field_name)
    if floor is not None:
        threshold = max(threshold, floor)
    return threshold


def status_for(confidence: float, field_name: str, noise_level: str) -> str:
    if confidence >= green_threshold(field_name, noise_level):
        return config.STATUS_GREEN
    if confidence >= config.AMBER_THRESHOLD:
        return config.STATUS_AMBER
    return config.STATUS_RED


def score_candidate(
    candidate: FieldCandidate,
    *,
    asr_confidence: float = config.DEFAULT_ASR_CONFIDENCE,
    alternatives: Sequence[str] = (),
    noise_level: str = "low",
    today: date,
    is_valid: ValidityCheck | None = None,
) -> ScoredField:
    """Score one candidate."""
    reasons: list[str] = []

    asr = min(max(asr_confidence, 0.0), 1.0)
    if asr < config.DEFAULT_ASR_CONFIDENCE:
        reasons.append("low_asr_confidence")

    match = config.MATCH_SCORES.get(candidate.match_type, 1.0)
    if match < 1.0:
        reasons.append("loose_match")

    if candidate.llm_agreement is None:
        agreement, agreement_reasons = agreement_score(candidate, alternatives, today)
        reasons.extend(agreement_reasons)
    else:
        agreement = candidate.llm_agreement
    reasons.extend(candidate.notes)

    lexicon_score = candidate.match_score if candidate.name in ("name", "village") else 1.0
    if lexicon_score < 1.0:
        reasons.append("fuzzy_match")

    base = (
        config.WEIGHTS.asr * asr
        + config.WEIGHTS.match * match
        + config.WEIGHTS.agreement * agreement
        + config.WEIGHTS.lexicon * lexicon_score
    )

    penalty = 1.0
    if (
        candidate.name in config.RISK_BEARING_NUMERALS
        or measurements.is_measurement(candidate.name)
    ):
        penalty = config.NUMERAL_PENALTY
        reasons.append("numeral_penalty")

    valid = True if is_valid is None else bool(is_valid(candidate.name, candidate.value))
    if not valid:
        reasons.append("invalid_value")

    confidence = base * penalty * (1.0 if valid else 0.0)
    # A value only the model produced is never allowed near green: it is read back
    # like any other uncertain value, whether or not the model sounded sure.
    if "llm_only" in candidate.notes:
        confidence = min(confidence, config.LLM_ONLY_CAP)
        # Not garbage either: it is a value the worker has to confirm, which is
        # exactly the amber contract. Below the floor it would force the keypad.
        confidence = max(confidence, config.AMBER_THRESHOLD)
    confidence = min(max(confidence, 0.0), 1.0)

    status = config.STATUS_RED if not valid else status_for(confidence, candidate.name, noise_level)
    if noise_level == "high" and status != config.STATUS_GREEN:
        reasons.append("noise_high_threshold")

    return ScoredField(
        name=candidate.name,
        value=candidate.value,
        display=display_value(candidate.name, candidate.value),
        confidence=round(confidence, 3),
        status=status,
        reasons=tuple(dict.fromkeys(reasons)),
        match_type=candidate.match_type,
    )
