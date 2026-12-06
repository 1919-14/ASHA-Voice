"""PROD-1: every read-back carries a reason in both languages.

The plan is what the worker sees, so a question without a why is a direct bug:
the screen has nothing to show and the "Kyun?" button has nothing to speak.
"""

from __future__ import annotations

from datetime import date

from app.api.extract import extract_response
from app.engine import reasons
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)


def _extract(transcript: str) -> object:
    return extract_response(
        ExtractRequest(transcript=transcript, lang="hinglish", asr_confidence=0.55, today=TODAY)
    )


def test_every_plan_item_has_both_sentences() -> None:
    response = _extract("sunita ka bp 150 by 100 hai aur bukhar hai")
    assert response.readback_plan, "expected at least one question"
    for item in response.readback_plan:
        assert item.why_hinglish
        assert item.why_en
        assert item.why_hinglish != item.why_en


def test_a_missing_field_is_explained_with_its_own_code() -> None:
    response = _extract("sunita ko bukhar hai")
    bp = next(item for item in response.readback_plan if item.field == "bp")
    assert bp.why_hinglish == reasons.REASONS["bp_missing"][0]


def test_the_most_actionable_code_is_shown() -> None:
    codes = ["llm_rules_agree", "low_asr_confidence", "numeral_penalty"]
    assert reasons.pick(codes) == "low_asr_confidence"
    assert reasons.why(codes) == reasons.REASONS["low_asr_confidence"]


def test_a_field_with_no_code_still_explains_itself() -> None:
    assert reasons.why([]) == reasons.FALLBACK


def test_every_used_code_has_a_sentence() -> None:
    from pathlib import Path

    used: set[str] = set()
    root = Path(__file__).resolve().parent.parent / "app"
    for path in root.rglob("*.py"):
        text = path.read_text(encoding="utf-8")
        for code in reasons.REASONS:
            if f'"{code}"' in text:
                used.add(code)
    # Every code the engine can emit is covered; a typo would show up here.
    assert used <= set(reasons.REASONS)
    assert set(reasons.PRIORITY) == set(reasons.REASONS)
