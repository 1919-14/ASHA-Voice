"""FIX-4: a regression set of realistic Chrome-style transcripts.

Every entry is a scripted variant of a visit note the way Chrome's Hindi
recogniser returns it: fillers, odd spacing, `baata`/`over`/`by` separators,
Devanagari, mixed script, honorifics and kin words. The expected values are what
a careful human would write down, not what the current code happens to return.

The owner adds real captured transcripts to the same file in the same format;
nothing here is claimed to be real speech.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from app.nlp.extractor import extract

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "messy_transcripts.json"
TODAY = date(2026, 12, 6)
ROWS: list[dict] = json.loads(FIXTURE.read_text(encoding="utf-8"))


def _same(expected: object, actual: object) -> bool:
    if isinstance(expected, dict) and isinstance(actual, dict):
        return expected == actual
    if isinstance(expected, list) and isinstance(actual, list):
        return sorted(map(str, expected)) == sorted(map(str, actual))
    return str(expected).strip().lower() == str(actual).strip().lower()


@pytest.mark.parametrize("row", ROWS, ids=[row["transcript"][:32] for row in ROWS])
def test_messy_transcript(row: dict) -> None:
    extraction = extract(row["transcript"], TODAY)
    for name, expected in row["expected"].items():
        if name == "kin":
            assert extraction.kin_reference == expected, row["transcript"]
            continue
        candidate = extraction.candidates.get(name)
        actual = None if candidate is None else candidate.value
        assert _same(expected, actual), f"{row['transcript']!r}: {name}"


def test_the_set_is_large_enough() -> None:
    assert len(ROWS) >= 80


def test_devanagari_and_honorifics_are_represented() -> None:
    text = " ".join(row["transcript"] for row in ROWS)
    assert any("\u0900" <= character <= "\u097f" for character in text)
    assert any(title in text.lower().split() for title in ("ji", "didi", "devi"))
