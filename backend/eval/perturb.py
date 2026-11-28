"""Seeded simulation of speech-recognition errors.

This is a simulator, not a recogniser. Real Chrome transcripts are reported separately
and with their count, if a human adds any.
"""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Any

from eval.build_dataset import NAMES, VILLAGES, Example

# Numeral confusions that a Hindi/English recogniser plausibly makes.
NUMERAL_CONFUSIONS: dict[str, str] = {
    "150": "115",
    "115": "150",
    "140": "110",
    "130": "180",
    "120": "100",
    "100": "160",
    "90": "70",
    "80": "60",
    "10": "70",
    "7": "1",
    "6": "16",
    "5": "15",
    "4": "14",
    "3": "13",
    "2": "12",
    "14": "40",
}

NOISE_LEVELS = ("low", "medium", "high")
ERRORS_PER_LEVEL = {"low": 1, "medium": 2, "high": 3}
CONFIDENCE_RANGE = {"low": (0.88, 0.95), "medium": (0.78, 0.87), "high": (0.62, 0.77)}


@dataclass(frozen=True)
class Perturbed:
    """One utterance as the recogniser might have produced it."""

    text: str
    alternatives: tuple[dict[str, Any], ...]
    asr_confidence: float
    # Field names the simulator corrupted, i.e. where the audio no longer matches truth.
    corrupted: frozenset[str]


def _operations(example: Example) -> list[str]:
    ops: list[str] = []

    if "name" in example.truth:
        ops.append("name")
    if "village" in example.truth:
        ops.append("village")
    for numeric in ("bp", "pregnancy_months", "baby_age_days", "weight_kg"):
        if numeric in example.truth:
            ops.append(numeric)
    if example.truth.get("symptoms"):
        ops.append("symptoms")
    ops.append("script")
    return ops


def _swap_pick(rng: random.Random, current: str, pool: tuple[str, ...]) -> str:
    options = [item for item in pool if item != current]
    return rng.choice(options)


def _corrupt(example: Example, op: str, text: str, rng: random.Random) -> str:
    truth = example.truth

    if op == "name":
        current = str(truth["name"])
        return text.replace(current, _swap_pick(rng, current, NAMES), 1)

    if op == "village":
        current = str(truth["village"])
        return text.replace(current, _swap_pick(rng, current, VILLAGES), 1)

    if op == "bp":
        bp = truth["bp"]
        original = f"{bp['sys']}/{bp['dia']}"
        swapped_sys = NUMERAL_CONFUSIONS.get(str(bp["sys"]), str(bp["sys"]))
        return text.replace(original, f"{swapped_sys}/{bp['dia']}", 1)

    if op in ("pregnancy_months", "baby_age_days", "weight_kg"):
        original = str(truth[op])
        swapped = NUMERAL_CONFUSIONS.get(original, original)
        if swapped == original:
            swapped = f"{original}0"
        return text.replace(original, swapped, 1)

    if op == "symptoms":
        symptoms = truth.get("symptoms") or []
        if "headache" in symptoms:
            return text.replace("sar dard hai", "", 1).replace(", ,", ",").replace(" ,", ",")
        if "fever" in symptoms:
            return text.replace("bukhar hai", "", 1).replace(", ,", ",")
        if "not_feeding" in symptoms:
            return text.replace("doodh nahi pee raha", "doodh pee raha hai", 1)
        return text

    if op == "script":
        # Mixed script: a Devanagari "BP" in an otherwise roman sentence.
        return text.replace("BP", "बीपी", 1)

    return text


def _alternatives(text: str, noise: str, rng: random.Random) -> tuple[dict[str, Any], ...]:
    count = {"low": 1, "medium": 2, "high": 3}[noise]
    alternatives = [{"text": text, "confidence": 1.0}]

    for _ in range(count - 1):
        variant = text
        # A plausible competing reading: one digit shifted.
        for digit, replacement in NUMERAL_CONFUSIONS.items():
            if digit in variant:
                variant = variant.replace(digit, replacement, 1)
                break
        alternatives.append({"text": variant, "confidence": 0.0})

    return tuple(alternatives)


def perturb(example: Example, noise: str, rng: random.Random) -> Perturbed:
    if noise not in NOISE_LEVELS:
        raise ValueError(f"unknown noise level: {noise}")

    operations = _operations(example)
    rng.shuffle(operations)
    chosen = operations[: min(ERRORS_PER_LEVEL[noise], len(operations))]

    text = example.text
    corrupted: set[str] = set()

    for op in chosen:
        updated = _corrupt(example, op, text, rng)
        if updated != text:
            text = updated
            corrupted.add(op)

    low, high = CONFIDENCE_RANGE[noise]
    confidence = round(rng.uniform(low, high), 2)

    return Perturbed(
        text=text,
        alternatives=_alternatives(text, noise, rng),
        asr_confidence=confidence,
        corrupted=frozenset(corrupted),
    )
