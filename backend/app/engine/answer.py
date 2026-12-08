"""Classify a spoken answer to a read-back question.

Four outcomes: confirm, reject, correct (with a parsed value) and unclear. The
classifier reuses the same number parser and lexicons as extraction, so "ek sau
bees by assi" is read the same way whoever speaks it.

A correction is only accepted when the parsed value is plausible. An impossible
value becomes `unclear` so the worker is asked again, rather than being written
into the record as green.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any, Literal

from app.engine.confidence import display_value
from app.engine.rules import is_plausible
from app.nlp import lexicon, measurements
from app.nlp.normalizer import normalize
from app.nlp.numbers import extract_numbers

Intent = Literal["confirm", "reject", "correct", "unclear"]

CONFIRM_WORDS = {
    "haan",
    "ha",
    "han",
    "ji",
    "sahi",
    "theek",
    "thik",
    "yes",
    "yeah",
    "correct",
    "right",
    "ok",
    "okay",
    "हाँ",
    "हां",
    "जी",
    "सही",
    "ठीक",
}

REJECT_WORDS = {"nahi", "nahin", "galat", "no", "nope", "wrong", "नहीं", "नही", "गलत"}

# Phrases that mean "I did not catch that". They contain a negation word, so they
# must be checked BEFORE the reject list, otherwise "samajh nahi aaya" is read as
# "the value is wrong" and the worker is asked to supply a new one.
UNCLEAR_PHRASES = (
    "samajh nahi aaya",
    "samajh nahi aya",
    "samajh nahi aayi",
    "nahi samjha",
    "nahi samajh",
    "kya bola",
    "didn't understand",
    "did not understand",
    "say again",
    "dobara bolein",
)

NUMERIC_FIELDS = {
    "pregnancy_months",
    "pregnancy_weeks",
    "baby_age_days",
    "weight_kg",
    "anc_visit_no",
    "hb_level",
    "ifa_tablets",
    "tt_dose",
    "cough_days",
    "baby_weight_kg",
    "breathing_rate",
}

RELATIVE_DATES: tuple[tuple[str, int], ...] = (
    ("agle hafte", 7),
    ("agle hafta", 7),
    ("agle mahine", 30),
    ("agle mahina", 30),
    ("parson", 2),
    ("kal", 1),
)
DAYS_AFTER_RE = re.compile(r"(\d{1,3})\s*din\s*baad")
WEEKS_AFTER_RE = re.compile(r"(\d{1,2})\s*(?:hafte|hafta|week|weeks)\s*baad")


@dataclass(frozen=True)
class AnswerResult:
    """Outcome of one spoken answer."""

    intent: Intent
    value: Any = None
    display: str | None = None


def _parse_bp(utterance: str) -> dict[str, int] | None:
    numbers = extract_numbers(utterance)
    if len(numbers) < 2:
        return None
    return {"sys": int(numbers[0]), "dia": int(numbers[1])}


def _parse_next_visit(utterance: str, today: date) -> str | None:
    for phrase, days in RELATIVE_DATES:
        if re.search(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", utterance):
            return (today + timedelta(days=days)).isoformat()

    match = DAYS_AFTER_RE.search(utterance)
    if match is not None:
        return (today + timedelta(days=int(match.group(1)))).isoformat()

    match = WEEKS_AFTER_RE.search(utterance)
    if match is not None:
        return (today + timedelta(days=7 * int(match.group(1)))).isoformat()

    iso = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", utterance)
    return iso.group(1) if iso is not None else None


def _parse_name(utterance: str, current: Any) -> str | None:
    for token in re.split(r"\s+", utterance):
        if not token:
            continue
        result = lexicon.best_fuzzy(token, lexicon.names())
        if result is not None:
            return result[0]
    # "wahi naam" style answers: nothing new was said, keep the current value.
    return str(current) if current is not None else None


def _parse_village(utterance: str, current: Any) -> str | None:
    after_gaon = re.search(r"(?:gaon|village)\s+([a-z]+)", utterance)
    if after_gaon is not None:
        spoken = after_gaon.group(1)
        result = lexicon.best_fuzzy(spoken, lexicon.villages())
        return result[0] if result is not None else spoken.capitalize()

    for token in re.split(r"\s+", utterance):
        if not token:
            continue
        result = lexicon.best_fuzzy(token, lexicon.villages())
        if result is not None:
            return result[0]
    return str(current) if current is not None else None


def _parse_value(field: str, utterance: str, current: Any, today: date) -> Any | None:
    """Parse a corrected value for this field, or None if nothing usable was said."""
    measured = measurements.parse_answer(field, utterance)
    if measured is not None:
        return measured
    if field == "bp":
        return _parse_bp(utterance)

    if field in NUMERIC_FIELDS:
        numbers = extract_numbers(utterance)
        if not numbers:
            return None
        value: float = numbers[0]
        if field in ("pregnancy_months", "pregnancy_weeks", "baby_age_days"):
            return int(value)
        return value

    if field == "next_visit":
        return _parse_next_visit(utterance, today)

    if field == "lmp_date":
        from app.nlp.extractor import _lmp_date

        found = _lmp_date(utterance, today)
        return found.value if found is not None else None

    if field in {
        "guardian_name",
        "tola_address",
        "phone",
        "cord_condition",
        "breastfeeding",
        "referred_to",
    }:
        text = utterance.strip()
        return text if text else None

    if field == "vaccines_given":
        found = [
            label
            for pattern, label in (
                (r"\bbcg\b", "BCG"),
                (r"\bopv\b|polio", "OPV"),
                (r"\bhepatitis\s*b\b|\bhep\s*b\b", "Hep B"),
                (r"\bmeasles\b", "Measles"),
            )
            if re.search(pattern, utterance)
        ]
        return found or None

    if field == "name":
        return _parse_name(utterance, current)

    if field == "village":
        return _parse_village(utterance, current)

    if field == "symptoms":
        found = [
            code
            for code in lexicon.canonical_symptoms()
            if re.search(r"(?<!\w)" + re.escape(code) + r"(?!\w)", utterance)
        ]
        return found or None

    if field == "visit_type":
        found = lexicon.detect_visit_kind(utterance)
        return found if found != "general" else None

    return None


def _has_reject_word(utterance: str) -> bool:
    return any(
        re.search(r"(?<!\w)" + re.escape(word) + r"(?!\w)", utterance)
        for word in REJECT_WORDS
    )


def _has_confirm_word(utterance: str) -> bool:
    return any(
        re.search(r"(?<!\w)" + re.escape(word) + r"(?!\w)", utterance)
        for word in CONFIRM_WORDS
    )


def classify(
    field: str,
    current_value: Any,
    utterance: str,
    today: date,
    lang: str = "hinglish",
) -> AnswerResult:
    """Decide what the worker meant, and parse a value when they corrected one."""
    del lang  # Both languages share the same word lists for now.

    normalised = normalize(utterance).text
    if not normalised:
        return AnswerResult(intent="unclear")

    if any(phrase in normalised for phrase in UNCLEAR_PHRASES):
        return AnswerResult(intent="unclear")

    rejected = _has_reject_word(normalised)
    parsed = _parse_value(field, normalised, current_value, today)

    # A rejection plus a new value is a correction, not a rejection.
    if parsed is not None and not _same(parsed, current_value):
        if is_plausible(field, parsed, today):
            return AnswerResult(
                intent="correct",
                value=parsed,
                display=display_value(field, parsed),
            )
        # Impossible value: do not accept it, ask again.
        return AnswerResult(intent="unclear")

    if rejected:
        return AnswerResult(intent="reject")

    if _has_confirm_word(normalised):
        return AnswerResult(intent="confirm")

    # A repeat of the current value counts as confirmation.
    if parsed is not None and _same(parsed, current_value):
        return AnswerResult(intent="confirm")

    return AnswerResult(intent="unclear")


def _same(left: Any, right: Any) -> bool:
    if left is None or right is None:
        return False
    if isinstance(left, dict) and isinstance(right, dict):
        return left == right
    if isinstance(left, int | float) and isinstance(right, int | float):
        return abs(float(left) - float(right)) < 1e-9
    return str(left) == str(right)
