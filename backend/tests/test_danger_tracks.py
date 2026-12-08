"""WF-A3: danger rules are scoped to the selected track and its boundaries."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def ask(fields: dict[str, Any], track: str) -> list[dict[str, Any]]:
    response = client.post(
        "/api/danger",
        json={"fields": fields, "track": track, "visit_kind": "general"},
    )
    assert response.status_code == 200, response.text
    return response.json()["danger_alerts"]


def ids(fields: dict[str, Any], track: str) -> set[str]:
    return {alert["rule_id"] for alert in ask(fields, track)}


class TestAncBoundaries:
    def test_bp_below_at_above(self) -> None:
        assert "anc_high_bp" not in ids({"bp": {"sys": 139, "dia": 89}}, "ANC")
        assert "anc_high_bp" in ids({"bp": {"sys": 140, "dia": 90}}, "ANC")
        assert "anc_high_bp" in ids({"bp": {"sys": 160, "dia": 100}}, "ANC")

    def test_hb_below_at_above(self) -> None:
        assert "anc_low_hb" not in ids({"hb_level": 7.0}, "ANC")
        assert "anc_low_hb" in ids({"hb_level": 6.9}, "ANC")
        assert "anc_low_hb" not in ids({"hb_level": 8.0}, "ANC")

    def test_symptoms(self) -> None:
        assert "preg_bleeding" in ids({"symptoms": ["bleeding"]}, "ANC")
        assert "anc_severe_headache" in ids({"symptoms": ["headache"]}, "ANC")
        assert "anc_blurred_vision" in ids({"symptoms": ["blurred_vision"]}, "ANC")

    def test_bp_with_swelling(self) -> None:
        assert "anc_bp_swelling" not in ids({"bp": {"sys": 150, "dia": 100}}, "ANC")
        assert "anc_bp_swelling" in ids(
            {"bp": {"sys": 150, "dia": 100}, "symptoms": ["swelling"]}, "ANC"
        )

    def test_alerts_are_unreviewed_and_have_ids(self) -> None:
        for alert in ask({"bp": {"sys": 150, "dia": 100}}, "ANC"):
            assert alert["rule_id"]
            assert alert["reviewed_by_clinician"] is False


class TestHbncBoundaries:
    def test_temperature_high_and_low(self) -> None:
        assert "hbnc_temp_high" not in ids({"temp_c": 37.5}, "HBNC")
        assert "hbnc_temp_high" in ids({"temp_c": 37.6}, "HBNC")
        assert "hbnc_temp_low" not in ids({"temp_c": 35.8}, "HBNC")
        assert "hbnc_temp_low" in ids({"temp_c": 35.7}, "HBNC")

    def test_breathing_boundary(self) -> None:
        assert "hbnc_fast_breathing_rate" not in ids({"breathing_rate": 59}, "HBNC")
        assert "hbnc_fast_breathing_rate" in ids({"breathing_rate": 60}, "HBNC")

    def test_feeding_and_cord(self) -> None:
        assert "hbnc_not_feeding" in ids({"symptoms": ["not_feeding"]}, "HBNC")
        assert "hbnc_cord_pus" in ids({"cord_condition": "pus"}, "HBNC")
        assert "hbnc_cord_redness" in ids({"cord_condition": "redness"}, "HBNC")
        assert not ids({"cord_condition": "normal"}, "HBNC")

    def test_low_birth_weight_is_a_note_not_an_emergency(self) -> None:
        at = ask({"baby_weight_kg": 2.5}, "HBNC")
        below = ask({"baby_weight_kg": 2.49}, "HBNC")
        assert "hbnc_low_birth_weight" not in {alert["rule_id"] for alert in at}
        note = next(
            alert
            for alert in below
            if alert["rule_id"] == "hbnc_low_birth_weight"
        )
        assert note["severity"] == "note"
        assert note["reviewed_by_clinician"] is False


class TestGeneralBoundaries:
    def test_cough_boundary(self) -> None:
        assert "general_cough_14_days" not in ids({"cough_days": 13}, "GENERAL")
        assert "general_cough_14_days" in ids({"cough_days": 14}, "GENERAL")

    def test_sugar_boundary(self) -> None:
        assert "general_high_sugar" not in ids({"blood_sugar": 200}, "GENERAL")
        assert "general_high_sugar" in ids({"blood_sugar": 201}, "GENERAL")

    def test_general_bp(self) -> None:
        assert "general_high_bp" in ids({"bp": {"sys": 140, "dia": 90}}, "GENERAL")


@pytest.mark.parametrize(
    ("fields", "track", "forbidden"),
    [
        ({"hb_level": 6.0}, "HBNC", "anc_low_hb"),
        ({"bp": {"sys": 160, "dia": 100}}, "HBNC", "anc_high_bp"),
        ({"temp_c": 39.0}, "ANC", "hbnc_temp_high"),
        ({"breathing_rate": 70}, "ANC", "hbnc_fast_breathing_rate"),
        ({"blood_sugar": 250}, "HBNC", "general_high_sugar"),
        ({"cough_days": 20}, "ANC", "general_cough_14_days"),
    ],
)
def test_fields_cannot_fire_in_another_track(
    fields: dict[str, Any], track: str, forbidden: str
) -> None:
    assert forbidden not in ids(fields, track)
