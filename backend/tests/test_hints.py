"""FED-1: local lexicon hints are additive and never override the rules."""

from __future__ import annotations

from datetime import date

from app.api.extract import extract_response
from app.schemas import ExtractRequest, LexiconHints


def run(transcript: str, hints: LexiconHints) -> dict:
    response = extract_response(
        ExtractRequest(
            transcript=transcript,
            lang="hinglish",
            asr_confidence=0.9,
            noise_level="low",
            today=date(2026, 12, 7),
            lexicon_hints=hints,
        )
    )
    return {field.name: field for field in response.fields}


def test_an_alias_is_applied_before_the_rules() -> None:
    fields = run("suni gaon Rampur", LexiconHints(aliases={"suni": "Sunita"}))
    assert fields["name"].value == "Sunita"


def test_a_confirmed_name_not_in_the_lexicon_is_used() -> None:
    fields = run("Khusbu gaon Rampur", LexiconHints(names=["Khusbu"]))
    assert fields["name"].value == "Khusbu"
    assert "lexicon_hint" in fields["name"].reasons


def test_a_confirmed_village_is_used() -> None:
    fields = run("Sunita gaon Nayagaon", LexiconHints(villages=["Nayagaon"]))
    assert fields["village"].value == "Nayagaon"


def test_a_hint_does_not_override_a_name_the_rules_found() -> None:
    fields = run("Meena gaon Rampur", LexiconHints(names=["Khusbu"]))
    assert fields["name"].value == "Meena"


def test_no_hints_behaves_exactly_as_before() -> None:
    fields = run("Meena gaon Rampur", LexiconHints())
    assert fields["name"].value == "Meena"
