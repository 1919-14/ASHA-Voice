"""Every weight, threshold and penalty in one file.

Tuning happens here and nowhere else, so a threshold change cannot hide inside a
function. The development split of the evaluation dataset is the only place these
values may be fitted (see docs/context/11_EVALUATION_SPEC.md).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True)
class Weights:
    """Signal weights. They must sum to 1.0."""

    asr: float = 0.35
    match: float = 0.25
    agreement: float = 0.20
    lexicon: float = 0.20


WEIGHTS: Final = Weights()

# A named field is worth more than one inferred from shape alone.
MATCH_SCORES: Final[dict[str, float]] = {"strict": 1.0, "loose": 0.6}

# Used when the client did not send an utterance confidence.
DEFAULT_ASR_CONFIDENCE: Final = 0.8

# Multiplied into numeric fields. See docs/QUESTIONS.md Q-001 and DECISIONS.md D-017.
NUMERAL_PENALTY: Final = 0.9

# Which numerics the penalty applies to. Deliberately NOT every numeric field:
# a misheard blood pressure changes care, a misheard "seven months" does not, and
# penalising both would read back two fields for sample (a) and contradict the
# Round 1 claim that only blood pressure is read back.
RISK_BEARING_NUMERALS: Final[frozenset[str]] = frozenset(
    {"bp", "weight_kg", "baby_age_days", "next_visit", "blood_sugar"}
)

GREEN_THRESHOLD: Final = 0.85
AMBER_THRESHOLD: Final = 0.60

# In noise the evidence is weaker, so green requires more.
NOISY_GREEN_THRESHOLD: Final = 0.92

# Fields that must never be green below this, whatever the thresholds become.
NEVER_GREEN_BELOW: Final[dict[str, float]] = {"bp": 0.85, "next_visit": 0.85}

# Ceiling for a value only the optional LLM produced. Below green on purpose:
# 0.74 is amber, so it is read back instead of quietly accepted.
LLM_ONLY_CAP: Final = 0.74

STATUS_GREEN: Final = "green"
STATUS_AMBER: Final = "amber"
STATUS_RED: Final = "red"

# POL-2: what a silent mistake costs, relative to an unnamed field. These are
# clinician assumptions, not measurements, and they are the only weights the
# expected-harm planner uses.
HARM_WEIGHTS: Final[dict[str, float]] = {
    "bp": 3.0,
    "blood_sugar": 3.0,
    "hb_level": 3.0,
    "danger_symptoms": 3.0,
    "symptoms": 2.0,
    "pregnancy_months": 2.0,
    "pregnancy_weeks": 2.0,
    "baby_age_days": 2.0,
    "baby_weight_kg": 2.5,
    "breathing_rate": 3.0,
    "respiratory_rate": 3.0,
    "cord_condition": 2.5,
    "breastfeeding": 2.0,
    "weight_kg": 2.0,
    "lmp_date": 2.0,
    "anc_visit_no": 1.5,
    "ifa_tablets": 1.2,
    "tt_dose": 1.2,
    "vaccines_given": 1.5,
    "cough_days": 2.0,
    "referred_to": 2.0,
    "next_visit": 1.5,
    "conditions": 1.5,
    "name": 1.0,
    "guardian_name": 1.0,
    "tola_address": 1.0,
    "phone": 1.2,
    "village": 1.0,
}
DEFAULT_HARM: Final = 1.0

# Below this expected harm a non-green field is not worth a question. Red fields
# are always asked, whatever the score, because they cannot be saved unconfirmed.
HARM_THRESHOLD: Final = 0.10

# PLANNER=threshold is the shipped default. eval/planner_compare.py measured the
# expected-harm ordering at 9.14% harm-weighted silent error against 8.84% for this
# one on the test split, so expected_harm is available but not the default until a
# later measurement is at least as good (POL-2 acceptance).
DEFAULT_PLANNER: Final = "threshold"
