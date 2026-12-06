"""Generate the BENCH-1 recording script (10 minutes, 100 utterances).

    python tools/benchmark/make_script.py

The prompts are seeded and cover maternal and child visits, both languages. They
are synthetic: a human must read them aloud before any benchmark number means
anything.
"""

from __future__ import annotations

import csv
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "asha-voice-context" / "data"
OUT = Path(__file__).resolve().parent / "script.csv"

SEED = 11
ROWS = 100
SECONDS_PER_ROW = 6  # 100 * 6 s = 10 minutes


def load(name: str) -> list:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def maternal(rng: random.Random, names: list[str], villages: list[str], symptoms: list[str]) -> tuple[str, dict]:
    name = rng.choice(names)
    village = rng.choice(villages)
    months = rng.randint(1, 9)
    sys = rng.choice([90, 100, 110, 120, 130, 140, 150, 160])
    dia = rng.choice([60, 70, 80, 90, 100, 110])
    symptom = rng.choice(symptoms)
    text = f"{name}, {months} mahine, BP {sys} by {dia}, {symptom}, gaon {village}."
    return text, {
        "name": name,
        "village": village,
        "pregnancy_months": months,
        "bp": {"sys": sys, "dia": dia},
        "symptoms": [symptom],
    }


def child(rng: random.Random, names: list[str], villages: list[str], symptoms: list[str]) -> tuple[str, dict]:
    name = rng.choice(names)
    village = rng.choice(villages)
    days = rng.randint(1, 28)
    symptom = rng.choice(symptoms)
    text = f"{name} ka bachcha, {days} din ka, {symptom}, gaon {village}."
    return text, {
        "name": name,
        "village": village,
        "baby_age_days": days,
        "symptoms": [symptom],
    }


def main() -> None:
    rng = random.Random(SEED)
    names = load("names_demo.json")
    villages = load("villages_demo.json")
    symptom_table = load("symptoms_seed.json")
    symptoms = [
        phrase
        for phrases in symptom_table.values()
        if isinstance(phrases, list)
        for phrase in phrases
    ]

    rows = []
    for index in range(ROWS):
        domain = "maternal" if index % 5 < 3 else "child"
        maker = maternal if domain == "maternal" else child
        text, expect = maker(rng, names, villages, symptoms)
        rows.append(
            {
                "id": f"b{index + 1:03d}",
                "domain": domain,
                "language": "hinglish",
                "reference": text,
                "expect_json": json.dumps(expect, ensure_ascii=False),
                "seconds": SECONDS_PER_ROW,
            }
        )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"wrote {len(rows)} prompts ({ROWS * SECONDS_PER_ROW / 60:g} minutes) to {OUT}")


if __name__ == "__main__":
    main()
