"""Dynamic measurements: JSON-defined vitals are extracted, scored and asked."""

from __future__ import annotations

from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.api.extract import extract_response
from app.main import app
from app.schemas import ExtractRequest

client = TestClient(app)


def run(transcript: str) -> dict:
    response = extract_response(
        ExtractRequest(
            transcript=transcript,
            lang="hinglish",
            asr_confidence=0.8,
            noise_level="low",
            today=date(2026, 12, 7),
        )
    )
    return {
        "fields": {field.name: field for field in response.fields},
        "plan": response.readback_plan,
    }


def test_multi_value_note_keeps_sugar_bp_and_temperature() -> None:
    result = run("Sunita ko sugar 250, BP 140/100 aur bukhar 120 degree hai, gaon Rampur.")
    fields = result["fields"]
    assert fields["blood_sugar"].value == 250
    assert fields["bp"].value == {"sys": 140, "dia": 100}
    # 120 with no unit cannot be a temperature on either scale: it stays as
    # spoken so plausibility rejects it instead of the old 48.9 C conversion.
    assert fields["temp_c"].value == 120
    assert fields["temp_c"].status == "red"
    assert "temperature_from_fahrenheit" not in fields["temp_c"].reasons
    # A red value is settled before the softer missing asks, so it comes first.
    assert [item.field for item in result["plan"]] == ["temp_c", "bp", "blood_sugar"]


def test_temperature_in_celsius_is_not_converted() -> None:
    fields = run("Sunita ko temperature 38.5 C hai, gaon Rampur.")["fields"]
    assert fields["temp_c"].value == 38.5
    assert fields["temp_c"].display == "38.5°C"


@pytest.mark.parametrize(
    ("transcript", "expected"),
    [
        ("Sunita ko bukhar 100 degree hai, gaon Rampur.", 37.8),
        ("Sunita ko bukhar 102 degree hai, gaon Rampur.", 38.9),
        ("Sunita ko temperature 38.5 hai, gaon Rampur.", 38.5),
        ("Sunita ko temperature 32 C hai, gaon Rampur.", 32.0),
        ("Sunita ko temperature 44 C hai, gaon Rampur.", 44.0),
    ],
)
def test_unitless_temperature_is_inferred_only_when_unambiguous(
    transcript: str, expected: float
) -> None:
    fields = run(transcript)["fields"]
    assert fields["temp_c"].value == expected
    assert fields["temp_c"].status != "red"


@pytest.mark.parametrize(
    "transcript",
    [
        "Sunita ko bukhar 45 degree hai, gaon Rampur.",
        "Sunita ko bukhar 89 degree hai, gaon Rampur.",
        "Sunita ko bukhar 112 degree hai, gaon Rampur.",
        "Sunita ko bukhar 120 degree hai, gaon Rampur.",
        "Sunita ko temperature 100 C hai, gaon Rampur.",
        "Sunita ko temperature 120 F hai, gaon Rampur.",
        "Sunita ko temperature 31.9 C hai, gaon Rampur.",
        "Sunita ko temperature 44.1 C hai, gaon Rampur.",
    ],
)
def test_impossible_temperature_is_red_not_converted(transcript: str) -> None:
    fields = run(transcript)["fields"]
    assert fields["temp_c"].status == "red"
    assert fields["temp_c"].confidence == 0.0


def test_fever_without_temperature_asks_for_it() -> None:
    result = run("Sunita ko bukhar hai, gaon Rampur.")
    assert "temp_c" not in result["fields"]
    asked = next(item for item in result["plan"] if item.field == "temp_c")
    assert asked.prompt_hinglish == "Temperature kitna tha?"
    assert asked.prompt_en == "What was the temperature?"
    assert asked.skippable is False


def test_heart_rate_spo2_and_respiratory_rate_are_config_driven() -> None:
    fields = run(
        "Sunita ko heart rate 112, oxygen 94, saans ki gati 24 hai, gaon Rampur."
    )["fields"]
    assert fields["heart_rate"].value == 112
    assert fields["heart_rate"].display == "112 bpm"
    assert fields["spo2"].value == 94
    assert fields["spo2"].display == "94%"
    assert fields["respiratory_rate"].value == 24
    assert fields["respiratory_rate"].display == "24/min"


def test_an_impossible_explicit_celsius_temperature_is_red() -> None:
    fields = run("Sunita ko temperature 120 C hai, gaon Rampur.")["fields"]
    assert fields["temp_c"].status == "red"
    assert fields["temp_c"].confidence == 0.0


def test_dynamic_labels_and_units_reach_the_client() -> None:
    response = client.post(
        "/api/extract",
        json={
            "transcript": "Sunita ko bukhar 102 degree hai, gaon Rampur.",
            "lang": "hinglish",
            "noise_level": "low",
            "today": "2026-12-07",
        },
    )
    assert response.status_code == 200
    body = response.json()
    temperature = next(field for field in body["fields"] if field["name"] == "temp_c")
    name = next(field for field in body["fields"] if field["name"] == "name")
    assert temperature["label_en"] == "Temperature"
    assert temperature["unit"] == "°C"
    assert "label_en" not in name


@pytest.mark.parametrize(
    ("field", "utterance", "expected"),
    [
        ("temp_c", "102", 38.9),
        ("heart_rate", "118", 118),
        ("spo2", "91", 91),
    ],
)
def test_spoken_answer_parses_dynamic_measurements(
    field: str, utterance: str, expected: float
) -> None:
    response = client.post(
        "/api/answer",
        json={"field": field, "current_value": None, "utterance": utterance},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "correct"
    assert body["value"] == expected
