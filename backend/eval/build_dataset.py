"""The 180 scripted, track-aware visit utterances, generated deterministically.

60 antenatal (ANC), 60 newborn (HBNC) and 60 general/immunisation, split into
development and test halves by id parity. Each example carries its expected care track
so the report can show metrics per track instead of hiding poor fields in one average.
The split is fixed in code so the same example can never drift between halves when the
seed changes. Schema: `Example(id, kind, track, text, truth, split, danger_expected)`;
`truth` is a field-name to value mapping, and synthetic ASR errors are applied later by
`eval.perturb` from the same seed.
"""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Any

SEED = 42

NAMES = (
    "Sunita",
    "Meena",
    "Kavita",
    "Anita",
    "Radha",
    "Pooja",
    "Lakshmi",
    "Sangeeta",
    "Nisha",
    "Rekha",
)

VILLAGES = (
    "Rampur",
    "Sultanpur",
    "Barwani",
    "Kotri",
    "Devgaon",
    "Bhilwara",
    "Nandpur",
    "Chandpur",
    "Sitapur",
    "Mahua",
)

VACCINES = ("polio", "BCG", "DTP")

# (kind, how many)
PLAN: tuple[tuple[str, int], ...] = (("antenatal", 60), ("newborn", 60), ("immunisation", 60))

KIND_TO_TRACK = {"antenatal": "ANC", "newborn": "HBNC", "immunisation": "GENERAL"}


@dataclass(frozen=True)
class Example:
    id: str
    kind: str
    track: str
    text: str
    truth: dict[str, Any]
    split: str
    danger_expected: bool


def _antenatal(rng: random.Random, index: int) -> tuple[str, dict[str, Any], bool]:
    name = rng.choice(NAMES)
    village = rng.choice(VILLAGES)
    months = rng.choice((3, 4, 5, 6, 7, 8, 9))
    sys = rng.choice((120, 130, 140, 150))
    dia = rng.choice((80, 90, 100))
    headache = rng.random() < 0.5

    symptoms = ["headache"] if headache else []
    if rng.random() < 0.3:
        symptoms.append("fever")

    parts = [f"{name}, {months} mahine", f"BP {sys}/{dia}"]
    if headache:
        parts.append("sar dard hai")
    if "fever" in symptoms:
        parts.append("bukhar hai")
    parts.append(f"gaon {village}")

    text = ", ".join(parts) + "."
    truth = {
        "name": name,
        "village": village,
        "pregnancy_months": months,
        "bp": {"sys": sys, "dia": dia},
        "symptoms": symptoms,
    }
    # The seeded rule fires on high blood pressure with a headache.
    danger = sys >= 140 and headache
    return text, truth, danger


def _newborn(rng: random.Random, index: int) -> tuple[str, dict[str, Any], bool]:
    name = rng.choice(NAMES)
    village = rng.choice(VILLAGES)
    days = rng.choice((2, 3, 5, 7, 10, 14))
    not_feeding = rng.random() < 0.5

    feeding = "doodh nahi pee raha" if not_feeding else "doodh pee raha hai"
    text = f"{name} ka bachcha, {days} din ka, {feeding}, bukhar hai, gaon {village}."

    symptoms = ["not_feeding", "fever"] if not_feeding else ["fever"]
    truth = {
        "name": name,
        "village": village,
        "baby_age_days": days,
        "symptoms": symptoms,
    }
    return text, truth, not_feeding


def _immunisation(rng: random.Random, index: int) -> tuple[str, dict[str, Any], bool]:
    name = rng.choice(NAMES)
    village = rng.choice(VILLAGES)
    months = rng.choice((2, 3, 4, 6, 9))
    weight = rng.choice((4, 5, 6, 8, 10, 12))

    text = f"{name}, {months} mahine, {weight} kilo, gaon {village}."
    truth = {
        "name": name,
        "village": village,
        "pregnancy_months": months,
        "weight_kg": weight,
    }
    return text, truth, False


BUILDERS = {
    "antenatal": _antenatal,
    "newborn": _newborn,
    "immunisation": _immunisation,
}


def split_for(index: int) -> str:
    """Even ids go to development, odd ids to test. Fixed, not random."""
    return "dev" if index % 2 == 0 else "test"


def build(seed: int = SEED) -> list[Example]:
    rng = random.Random(seed)
    examples: list[Example] = []
    index = 0

    for kind, count in PLAN:
        for _ in range(count):
            index += 1
            text, truth, danger = BUILDERS[kind](rng, index)
            examples.append(
                Example(
                    id=f"ex_{index:03d}",
                    kind=kind,
                    track=KIND_TO_TRACK[kind],
                    text=text,
                    truth=truth,
                    split=split_for(index),
                    danger_expected=danger,
                )
            )

    return examples


def by_split(examples: list[Example], split: str) -> list[Example]:
    return [example for example in examples if example.split == split]
