"""Real Chrome transcripts, once a human has captured them (H-1).

This file must stay honest: while the fixture is empty the test skips and says
so. It never pretends real speech recognition output was exercised.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from app.nlp.extractor import extract

FIXTURE = Path(__file__).parent / "fixtures" / "real_chrome_transcripts.json"
TODAY = date(2026, 11, 28)


def load_cases() -> list[dict[str, object]]:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def test_fixture_is_a_list() -> None:
    assert isinstance(load_cases(), list)


def test_fixture_entries_have_the_expected_shape() -> None:
    for case in load_cases():
        assert isinstance(case.get("text"), str), case
        assert case["text"].strip(), case
        assert "lang" in case, case


def test_real_transcripts_never_crash_the_extractor() -> None:
    cases = load_cases()
    if not cases:
        pytest.skip(
            "No real Chrome transcripts captured yet (human task H-1). "
            "Add entries to backend/tests/fixtures/real_chrome_transcripts.json."
        )

    for case in cases:
        extraction = extract(str(case["text"]), TODAY)
        assert extraction.normalized.text is not None
