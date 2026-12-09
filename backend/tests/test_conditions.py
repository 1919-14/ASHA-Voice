"""Dynamic condition profile: sugar, conditions, and only relevant asks (PROD-4).

The product rule: a missing value is asked when this patient is known to have the
condition, not because everyone is asked everything; and the worker can decline
an ask with a reason.
"""

from __future__ import annotations

from datetime import date

import pytest

from app.api.extract import extract_response
from app.schemas import ExtractRequest

TODAY = date(2026, 12, 6)
REPORTED = (
    "hum sunita ji ke ghar pe hai unhe sugar aur bp hai "
    "unki sugar 250 hai aur unki bp 180/100 hai"
)


def _run(transcript: str, prior: dict[str, object] | None = None) -> object:
    return extract_response(
        ExtractRequest(
            transcript=transcript,
            lang="hinglish",
            asr_confidence=0.9,
            today=TODAY,
            prior=prior,  # type: ignore[arg-type]
        )
    )


def _by_name(response: object, name: str) -> object:
    return next(field for field in response.fields if field.name == name)  # type: ignore[attr-defined]


def test_sugar_and_conditions_are_extracted_from_the_reported_sentence() -> None:
    response = _run(REPORTED)
    sugar = _by_name(response, "blood_sugar")
    assert sugar.value == 250
    assert sugar.display == "250"
    assert sugar.status == "green"
    assert _by_name(response, "conditions").value == ["diabetes", "hypertension"]
    assert _by_name(response, "name").value == "Sunita"


@pytest.mark.parametrize(
    ("transcript", "expected"),
    [
        ("mujhe malaria hai", ["malaria"]),
        ("unhe typhoid aur TB hai", ["tuberculosis", "typhoid"]),
        ("mujhe heart desease hai", ["heart_disease"]),
        ("unhe dil ki bimari hai", ["heart_disease"]),
        ("meri kidney kharab hai", ["ckd"]),
        ("use asthma hai", ["asthma"]),
        ("unhe mirgi hai", ["epilepsy"]),
        ("khoon ki kami hai", ["anemia"]),
        ("unhe gathiya hai", ["arthritis"]),
        ("mummy ko cancer hai", ["cancer"]),
        ("थायरॉइड और दमा है", ["asthma", "thyroid"]),
    ],
)
def test_widened_condition_vocabulary(
    transcript: str, expected: list[str]
) -> None:
    response = _run(transcript)
    assert _by_name(response, "conditions").value == expected


def test_text_without_a_condition_reports_none() -> None:
    response = _run("sunita ko thoda dard hai")
    assert "conditions" not in [field.name for field in response.fields]


def test_a_condition_before_a_number_is_still_a_condition() -> None:
    """"mujhe thyroid hai 12.5": the value belongs to thyroid, not to a non-condition."""
    response = _run("mujhe thyroid hai 12.5 aur mujhe sugar hai 205")
    conditions = _by_name(response, "conditions").value
    assert conditions == ["thyroid"]
    assert _by_name(response, "blood_sugar").value == 205


def test_a_reading_without_a_condition_word_is_not_a_condition() -> None:
    response = _run("sugar 250 hai")
    assert _by_name(response, "blood_sugar").value == 250
    assert "conditions" not in [field.name for field in response.fields]


def test_sugar_is_never_taken_as_the_patient_name() -> None:
    response = _run("sugar 250 hai")
    names = [field.name for field in response.fields]
    assert "name" not in names
    assert _by_name(response, "blood_sugar").value == 250


def test_devanagari_sugar() -> None:
    response = _run("सुनीता की शुगर 250 है")
    assert _by_name(response, "blood_sugar").value == 250


def test_a_known_patient_without_bp_is_not_asked_for_bp() -> None:
    prior = {"name": "Sunita", "village": "Rampur", "conditions": ["thyroid"]}
    response = _run("sunita ka sugar 250 hai gaon Rampur", prior)
    assert [item.field for item in response.readback_plan] == []


def test_a_known_patient_with_hypertension_is_asked_and_can_skip() -> None:
    prior = {
        "name": "Sunita",
        "village": "Rampur",
        "bp": {"sys": 150, "dia": 100},
        "conditions": ["hypertension"],
    }
    response = _run("sunita ka sugar 250 hai gaon Rampur", prior)
    bp = next(item for item in response.readback_plan if item.field == "bp")
    assert bp.skippable is True
    assert "BP ki bimari" in bp.why_hinglish


def test_diabetes_asks_for_sugar_even_on_a_first_mention() -> None:
    response = _run("sunita ko sugar hai, aaj khana theek khaya")
    sugar = next(item for item in response.readback_plan if item.field == "blood_sugar")
    assert sugar.skippable is True
    assert "sugar ki bimari" in sugar.why_hinglish


def test_a_different_patient_does_not_inherit_the_profile() -> None:
    prior = {
        "name": "Kavita",
        "village": "Rampur",
        "bp": {"sys": 150, "dia": 100},
        "conditions": ["hypertension"],
    }
    response = _run("sunita ka sugar 250 hai gaon Rampur", prior)
    fields = [item.field for item in response.readback_plan]
    assert "blood_sugar" not in fields
    # Unknown patient: BP is still asked once, and it is skippable.
    assert "bp" in fields
    bp = next(item for item in response.readback_plan if item.field == "bp")
    assert bp.skippable is True


def test_a_cured_condition_is_dropped_and_not_asked_again() -> None:
    prior = {
        "name": "Sunita",
        "village": "Rampur",
        "conditions": ["diabetes", "hypertension"],
        "blood_sugar": 250,
        "bp": {"sys": 150, "dia": 100},
    }
    response = _run("sunita gaon Rampur aayi, sugar theek ho gaya hai", prior)
    assert response.meta.conditions_resolved == ["diabetes"]
    assert response.meta.conditions_active == ["hypertension"]
    assert [item.field for item in response.readback_plan] == ["bp"]


def test_a_controlled_condition_is_not_a_cure() -> None:
    response = _run("sunita gaon Rampur, sugar control me hai")
    assert "diabetes" in response.meta.conditions_active
    assert any(item.field == "blood_sugar" for item in response.readback_plan)


def test_a_new_condition_appears_and_is_asked_about() -> None:
    prior = {
        "name": "Sunita",
        "village": "Rampur",
        "conditions": ["diabetes"],
        "blood_sugar": 250,
    }
    response = _run("sunita gaon Rampur, sugar theek ho gaya, ab thyroid hai", prior)
    assert response.meta.conditions_active == ["thyroid"]
    assert response.meta.conditions_resolved == ["diabetes"]
    # Thyroid has no linked reading in this product, so nothing extra is asked.
    assert all(item.field not in {"bp", "blood_sugar"} for item in response.readback_plan)


def test_devanagari_cure() -> None:
    prior = {"name": "सुनीता", "village": "रामपुर", "conditions": ["diabetes"]}
    response = _run("सुनीता gaon Rampur, शुगर ठीक हो गई है", prior)
    assert response.meta.conditions_resolved == ["diabetes"]
