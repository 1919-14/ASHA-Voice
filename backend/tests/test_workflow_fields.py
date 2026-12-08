"""WF-A2: track-relevant fields, ranges, templates and the kin regression."""

from __future__ import annotations

from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.engine.rules import is_plausible
from app.main import create_app
from app.nlp import field_specs, measurements
from app.nlp.extractor import extract

client = TestClient(create_app())
TODAY = date(2026, 12, 8)

# Each base case is one spoken shape. The second variant exercises the same
# parser with a case/spacing change or a trailing "hai".
BASE_CASES = [
    ("ANC", "LMP 5 march", "lmp_date", "2026-03-05"),
    ("ANC", "LMP 5/3", "lmp_date", "2026-03-05"),
    ("ANC", "paanch march ko LMP", "lmp_date", "2026-03-05"),
    ("ANC", "LMP 15/3/2026", "lmp_date", "2026-03-15"),
    ("ANC", "ANC visit 2", "anc_visit_no", 2),
    ("ANC", "ANC 4", "anc_visit_no", 4),
    ("ANC", "Hb 9.5", "hb_level", 9.5),
    ("ANC", "hemoglobin 8.2 g/dl", "hb_level", 8.2),
    ("ANC", "IFA 60 tablets", "ifa_tablets", 60),
    ("ANC", "iron tablets 30", "ifa_tablets", 30),
    ("ANC", "TT 2", "tt_dose", 2),
    ("ANC", "tetanus dose 1", "tt_dose", 1),
    ("ANC", "Sunita 7 mahine garbhvati", "pregnancy_months", 7),
    ("ANC", "Ramesh ki patni Sunita", "name", "Sunita"),
    ("ANC", "Sunita w/o Ramesh", "guardian_name", "Ramesh"),
    ("ANC", "guardian Ramesh", "guardian_name", "Ramesh"),
    ("ANC", "tola Patel mohalla", "tola_address", "Patel"),
    ("ANC", "Patel mohalla", "tola_address", "Patel"),
    ("ANC", "phone 9876543210", "phone", "9876543210"),
    ("ANC", "garbhvati 7 mahine", "pregnancy_months", 7),
    ("HBNC", "baby weight 2.8 kg", "baby_weight_kg", 2.8),
    ("HBNC", "bachche ka vajan 2.5 kg", "baby_weight_kg", 2.5),
    ("HBNC", "बच्चे का वजन 3 kg", "baby_weight_kg", 3.0),
    ("HBNC", "breathing rate 60", "breathing_rate", 60),
    ("HBNC", "bachcha 10 din ka", "baby_age_days", 10),
    ("HBNC", "baby 7 days old", "baby_age_days", 7),
    ("HBNC", "cord pus", "cord_condition", "pus"),
    ("HBNC", "naabhi se redness", "cord_condition", "redness"),
    ("HBNC", "cord normal", "cord_condition", "normal"),
    ("HBNC", "breastfeeding", "breastfeeding", "yes"),
    ("HBNC", "doodh nahi", "breastfeeding", "no"),
    ("HBNC", "BCG aur OPV", "vaccines_given", ["BCG", "OPV"]),
    ("HBNC", "Hep B aur measles", "vaccines_given", ["Hep B", "Measles"]),
    ("HBNC", "newborn 3 days old", "baby_age_days", 3),
    ("HBNC", "bachcha 14 din ka", "baby_age_days", 14),
    ("HBNC", "बच्चा 10 दिन का", "baby_age_days", 10),
    ("HBNC", "bachchi 21 din ki", "baby_age_days", 21),
    ("HBNC", "baby weight 5 kg", "baby_weight_kg", 5.0),
    ("HBNC", "breathing rate 44", "breathing_rate", 44),
    ("HBNC", "saans ki gati 50", "breathing_rate", 50),
    ("GENERAL", "sugar 250", "blood_sugar", 250),
    ("GENERAL", "BP 140 by 90", "bp", {"sys": 140, "dia": 90}),
    ("GENERAL", "bukhar 102", "temp_c", 38.9),
    ("GENERAL", "cough 20 days", "cough_days", 20),
    ("GENERAL", "khansi 14 din", "cough_days", 14),
    ("GENERAL", "refer PHC", "referred_to", "PHC"),
    ("GENERAL", "referred to hospital", "referred_to", "HOSPITAL"),
    ("GENERAL", "swelling", "symptoms", ["swelling"]),
    ("GENERAL", "blurred vision", "symptoms", ["blurred_vision"]),
    ("GENERAL", "fever", "symptoms", ["fever"]),
    ("GENERAL", "cough 3 days", "cough_days", 3),
    ("GENERAL", "sugar 90", "blood_sugar", 90),
    ("GENERAL", "BP 120 by 80", "bp", {"sys": 120, "dia": 80}),
    ("GENERAL", "bukhar 100", "temp_c", 37.8),
    ("GENERAL", "cough 30 days", "cough_days", 30),
    ("GENERAL", "referred to CHC", "referred_to", "CHC"),
    ("GENERAL", "sugar 300", "blood_sugar", 300),
    ("GENERAL", "blood sugar 180", "blood_sugar", 180),
    ("GENERAL", "BP 90 by 60", "bp", {"sys": 90, "dia": 60}),
    ("GENERAL", "swelling aur chakkar", "symptoms", ["swelling", "dizziness"]),
]


def _variants(text: str) -> list[str]:
    if text.isascii():
        return [text, text.upper()]
    return [text, text + " hai"]


CASES = [
    (track, variant, field, expected)
    for track, text, field, expected in BASE_CASES
    for variant in _variants(text)
]


@pytest.mark.parametrize(("track", "text", "field", "expected"), CASES)
def test_120_track_field_cases(
    track: str, text: str, field: str, expected: object
) -> None:
    assert len(CASES) >= 120
    response = client.post(
        "/api/extract",
        json={"transcript": text, "track": track, "today": TODAY.isoformat()},
    )
    assert response.status_code == 200, response.text
    fields = {item["name"]: item["value"] for item in response.json()["fields"]}
    assert fields.get(field) == expected, f"{text!r} -> {fields}"


def test_kin_case_never_invents_the_household_head_as_patient() -> None:
    extraction = extract(
        "ramesh bhai ki wife ka BP 130 by 90",
        TODAY,
    )

    assert extraction.kin_reference == {"head": "Ramesh", "relation": "wife"}
    assert extraction.candidates["guardian_name"].value == "Ramesh"
    assert "name" not in extraction.candidates


def test_rch_id_is_not_extracted_or_sent() -> None:
    extraction = extract("Sunita 7 mahine, RCH ID 123456789012", TODAY)

    assert "rch_id" not in extraction.candidates
    assert "123456789012" not in {
        str(candidate.value) for candidate in extraction.candidates.values()
    }


def test_lmp_boundaries_and_leap_day() -> None:
    leap = extract("LMP 29 feb", date(2024, 3, 1))
    assert leap.candidates["lmp_date"].value == "2024-02-29"

    future = extract("LMP 5 march", date(2026, 3, 1))
    assert "lmp_date" not in future.candidates


def test_every_new_field_has_labels_templates_and_harm_weight() -> None:
    names = {
        "guardian_name",
        "tola_address",
        "phone",
        "lmp_date",
        "hbnc_day",
        "temp_f",
        "cord_condition",
        "breastfeeding",
        "vaccines_given",
        "referred_to",
        "anc_visit_no",
        "hb_level",
        "ifa_tablets",
        "tt_dose",
        "cough_days",
        "baby_weight_kg",
        "breathing_rate",
    }
    for name in names:
        spec = field_specs.get(name)
        measured = measurements.get(name)
        assert spec is not None or measured is not None, name
        assert field_specs.label(name, "en") or measurements.label(name, "en")
        assert field_specs.label(name, "hinglish") or measurements.label(
            name, "hinglish"
        )
        assert field_specs.harm_weight(name) is not None or name in {
            "anc_visit_no",
            "hb_level",
            "ifa_tablets",
            "tt_dose",
            "cough_days",
            "baby_weight_kg",
            "breathing_rate",
        }


def test_ranges_reject_impossible_values() -> None:
    assert is_plausible("hb_level", 2.9, TODAY) is False
    assert is_plausible("hb_level", 18.1, TODAY) is False
    assert is_plausible("baby_weight_kg", 0.4, TODAY) is False
    assert is_plausible("baby_weight_kg", 6.1, TODAY) is False
    assert is_plausible("breathing_rate", 9, TODAY) is False
    assert is_plausible("cough_days", 366, TODAY) is False
    assert is_plausible("lmp_date", "2027-01-01", TODAY) is False
    assert is_plausible("phone", "12345", TODAY) is False
