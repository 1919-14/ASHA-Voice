"""HIST-4: procedures and medicines are part of the visit, not noise.

A patient is not only a sugar reading. The reported sentence names a thyroid
problem, a heart condition, an angioplasty and a patient name, and every one of
those has to survive the pipeline.
"""

from __future__ import annotations

from datetime import date

import pytest

from app.api.extract import extract_response
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)

REPORTED = (
    "mujhe thyroid hai 12.5, aur mujhe sugar hai 205 aur mujhe heart desease hai "
    "aur meri enjio plasty hui hai. aur mera naam sunita hai"
)


def _run(transcript: str) -> object:
    return extract_response(
        ExtractRequest(
            transcript=transcript,
            lang="hinglish",
            asr_confidence=0.9,
            today=TODAY,
        )
    )


def _by_name(response: object, name: str) -> object | None:
    for field in response.fields:  # type: ignore[attr-defined]
        if field.name == name:
            return field
    return None


def test_the_reported_sentence_keeps_every_history_field() -> None:
    response = _run(REPORTED)

    name = _by_name(response, "name")
    assert name is not None
    assert str(name.value).lower() == "sunita"

    conditions = _by_name(response, "conditions")
    assert conditions is not None
    assert "thyroid" in conditions.value
    assert "heart_disease" in conditions.value

    procedures = _by_name(response, "procedures")
    assert procedures is not None
    assert procedures.value == ["angioplasty"]

    sugar = _by_name(response, "blood_sugar")
    assert sugar is not None
    assert sugar.value == 205


def test_named_medicines_are_captured() -> None:
    response = _run("unhe metformin aur insulin chal rahi hai")
    medications = _by_name(response, "medications")
    assert medications is not None
    assert medications.value == ["insulin", "metformin"]


def test_a_transplant_is_a_procedure() -> None:
    response = _run("meri heart transplant hui hai")
    procedures = _by_name(response, "procedures")
    assert procedures is not None
    assert procedures.value == ["transplant"]


def test_a_vague_dawa_is_not_a_medication() -> None:
    response = _run("unhe dawa chal rahi hai")
    assert _by_name(response, "medications") is None


@pytest.mark.parametrize(
    ("transcript", "expected_name", "expected_word"),
    [
        # No punctuation at all, as an ASR engine often returns it.
        ("mujhe thyroid hai aur mera naam sunita hai", "sunita", "thyroid"),
        # A misspelling the speech engine actually produced.
        ("mujhe heart desease hai aur mera naam sunita hai", "sunita", "heart_disease"),
        # Devanagari script.
        ("मुझे थायरॉइड है और मेरा नाम सुनीता है", "sunita", "thyroid"),
        # A condition plus the medicine for it.
        ("mujhe thyroid hai aur levothyroxine chal rahi hai", None, "thyroid"),
    ],
)
def test_history_variants(
    transcript: str, expected_name: str | None, expected_word: str
) -> None:
    response = _run(transcript)

    if expected_name is not None:
        name = _by_name(response, "name")
        assert name is not None
        assert str(name.value).lower() == expected_name.lower()

    conditions = _by_name(response, "conditions")
    assert conditions is not None
    assert expected_word in conditions.value


def test_a_negated_condition_is_not_reported() -> None:
    response = _run("mujhe malaria nahi hai")
    assert _by_name(response, "conditions") is None


def test_no_procedure_is_reported_when_none_was_said() -> None:
    response = _run("sunita ka BP 120 by 80 hai")
    assert _by_name(response, "procedures") is None
    assert _by_name(response, "medications") is None
