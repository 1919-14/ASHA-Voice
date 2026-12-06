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
