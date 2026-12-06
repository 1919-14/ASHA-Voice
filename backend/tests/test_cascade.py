"""NLP-4: the cascade stops as soon as the required fields are settled."""

from __future__ import annotations

from datetime import date

import pytest

from app.api import extract as extract_api
from app.engine.cascade import tagger_candidate, threshold, unmet
from app.engine.confidence import ScoredField, display_value
from app.llm.provider import LlmOutcome
from app.schemas import ExtractRequest


def field(name: str, confidence: float, status: str = "green") -> ScoredField:
    value = {"sys": 120, "dia": 80} if name == "bp" else "Sunita"
    return ScoredField(
        name=name,
        value=value,
        display=display_value(name, value),
        confidence=confidence,
        status=status,
    )


def response(transcript: str, provider=None):
    original = extract_api.get_llm
    if provider is not None:
        extract_api.get_llm = lambda: provider
    try:
        return extract_api.extract_response(
            ExtractRequest(
                transcript=transcript,
                lang="hinglish",
                asr_confidence=0.9,
                noise_level="low",
                today=date(2026, 12, 7),
            )
        )
    finally:
        extract_api.get_llm = original


class FakeProvider:
    name = "fake"
    calls = 0

    def extract(self, transcript: str, *, today: date, lang: str) -> LlmOutcome:
        FakeProvider.calls += 1
        return LlmOutcome(values={"weight_kg": 55.0}, status="ok")


def test_a_missing_or_amber_required_field_is_unmet() -> None:
    assert unmet([field("name", 0.95), field("bp", 0.9)]) == []
    assert unmet([field("name", 0.95)]) == ["bp"]
    assert unmet([field("name", 0.95), field("bp", 0.7, "amber")]) == ["bp"]


def test_the_threshold_is_configurable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CASCADE_THRESHOLD", "0.97")
    assert threshold() == 0.97
    assert unmet([field("name", 0.95), field("bp", 0.95)]) == ["name", "bp"]


def test_the_tagger_only_returns_resolvable_names() -> None:
    assert tagger_candidate("Sunita ji ka BP 120/80 hai") is not None
    assert tagger_candidate("BP 120/80 hai") is None


def test_a_settled_note_does_not_call_the_provider() -> None:
    FakeProvider.calls = 0
    payload = response("Sunita ka BP 120/80 hai, gaon Rampur", FakeProvider())
    assert payload.meta.tiers_used == ["rules"]
    assert payload.meta.llm_called is False
    assert payload.meta.llm_status == "skipped"
    assert FakeProvider.calls == 0


def test_an_unsettled_note_reaches_the_provider() -> None:
    FakeProvider.calls = 0
    payload = response("Sunita, saat mahine", FakeProvider())
    assert payload.meta.tiers_used[-1] == "llm"
    assert payload.meta.llm_called is True
    assert FakeProvider.calls == 1
    assert any(item.name == "weight_kg" for item in payload.fields)


def test_keyless_responses_say_which_tiers_ran() -> None:
    payload = response("Sunita ka BP 120/80 hai")
    assert payload.meta.tiers_used == ["rules"]
    assert payload.meta.llm_called is False


def test_the_cascade_can_fill_a_missing_name_from_the_tagger() -> None:
    # The rules do not invent a name from a bare village; the tagger may recover
    # one only when it resolves against the lexicon.
    payload = response("Rekha ji, BP 120/80, gaon Rampur")
    assert "name" in {item.name for item in payload.fields}
