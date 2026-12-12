"""The two contract endpoints, exercised the way the frontend will call them."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())

TODAY = "2026-11-28"

SAMPLE_A = "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."
SAMPLE_B = "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai."
SAMPLE_C = "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo."


def extract(transcript: str, **overrides: Any) -> dict[str, Any]:
    body = {"transcript": transcript, "lang": "hinglish", "today": TODAY, **overrides}
    response = client.post("/api/extract", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def field_by_name(payload: dict[str, Any], name: str) -> dict[str, Any]:
    for field in payload["fields"]:
        if field["name"] == name:
            return field
    raise AssertionError(f"{name} missing from {[f['name'] for f in payload['fields']]}")


class TestAncTrackFields:
    def test_an_anc_note_keeps_the_blood_sugar(self) -> None:
        # The ANC field order omitted blood_sugar, so a measured sugar was
        # extracted and then silently dropped before it reached the response.
        payload = extract(
            "Sunita, do mahine ki pregnant hoon, BP 110/70, sugar 98, gaon Rampur."
        )
        assert field_by_name(payload, "blood_sugar")["value"] == 98


class TestTrace:
    def test_a_normal_response_carries_no_trace(self) -> None:
        assert extract(SAMPLE_A).get("meta", {}).get("trace", []) == []

    def test_the_trace_lists_the_stages_that_ran(self) -> None:
        payload = extract(SAMPLE_A, trace=True)
        stages = [step["stage"] for step in payload["meta"]["trace"]]
        assert stages[:2] == ["rules", "plan"]
        assert "danger" in stages
        rules = payload["meta"]["trace"][0]
        assert rules["output"]["bp"] == {"sys": 150, "dia": 100}
        assert rules["ms"] >= 0


class TestResponseShape:
    def test_top_level_keys_match_the_contract(self) -> None:
        payload = extract(SAMPLE_A)
        assert set(payload) == {
            "normalized_transcript",
            "fields",
            "readback_plan",
            # Additive (PROD-2): cross-visit consistency notices.
            "trend_notices",
            "danger_alerts",
            "meta",
        }

    def test_field_keys_match_the_contract(self) -> None:
        field = field_by_name(extract(SAMPLE_A), "bp")
        assert set(field) == {
            "name",
            "value",
            "display",
            "confidence",
            "status",
            "reasons",
            "needs_readback",
            # Additive (POL-1): calibrated probability, null when no mapping.
            "prob_correct",
            # Additive (ARB): which engine decided the value.
            "decided_by",
        }

    def test_meta(self) -> None:
        meta = extract(SAMPLE_A)["meta"]
        assert meta["visit_kind"] == "antenatal"
        assert meta["readback_cap"] == 4
        assert meta["thresholds"] == {"green": 0.85, "amber": 0.6}

    def test_normalized_transcript_is_reported(self) -> None:
        assert extract(SAMPLE_A)["normalized_transcript"] == (
            "sunita 7 mahine bp 150/100 headache hai gaon rampur"
        )


class TestSamples:
    def test_sample_a_reads_back_only_blood_pressure(self) -> None:
        payload = extract(SAMPLE_A)
        assert [item["field"] for item in payload["readback_plan"]] == ["bp"]
        assert field_by_name(payload, "bp")["status"] == "amber"
        assert field_by_name(payload, "bp")["needs_readback"] is True
        assert field_by_name(payload, "pregnancy_months")["status"] == "green"
        assert field_by_name(payload, "name")["status"] == "green"

    def test_sample_a_raises_its_danger_alert(self) -> None:
        alerts = extract(SAMPLE_A)["danger_alerts"]
        ids = {alert["rule_id"] for alert in alerts}
        assert "preg_high_bp_headache" in ids
        assert "anc_high_bp" in ids
        assert alerts[0]["reviewed_by_clinician"] is False
        assert "bp" in alerts[0]["matched_fields"]

    def test_sample_b_raises_its_danger_alert(self) -> None:
        alerts = extract(SAMPLE_B)["danger_alerts"]
        ids = {alert["rule_id"] for alert in alerts}
        assert "newborn_not_feeding_fever" in ids
        assert "hbnc_not_feeding" in ids
        assert extract(SAMPLE_B)["meta"]["visit_kind"] == "newborn"

    def test_sample_b_reads_back_the_baby_age(self) -> None:
        payload = extract(SAMPLE_B)
        # WF-A1: a newborn visit does not ask the mother's missing BP.
        assert [item["field"] for item in payload["readback_plan"]] == [
            "temp_c",
            "baby_age_days",
        ]
        # A fever with no temperature is an incomplete record, so it is asked.
        assert payload["readback_plan"][0]["prompt_en"] == "What was the temperature?"

    def test_sample_c_raises_no_alert(self) -> None:
        assert extract(SAMPLE_C)["danger_alerts"] == []

    def test_sample_c_reads_back_bp_and_weight(self) -> None:
        payload = extract(SAMPLE_C)
        assert [item["field"] for item in payload["readback_plan"]] == ["bp", "weight_kg"]


class TestSelectionRules:
    def test_green_fields_are_never_planned(self) -> None:
        payload = extract(SAMPLE_C)
        planned = {item["field"] for item in payload["readback_plan"]}
        for field in payload["fields"]:
            if field["status"] == "green":
                assert field["name"] not in planned

    def test_invalid_bp_is_red_and_asked_first(self) -> None:
        payload = extract("Sunita, bp 300 by 400, gaon Rampur")
        bp = field_by_name(payload, "bp")
        assert bp["status"] == "red"
        assert bp["confidence"] == 0.0
        assert "invalid_value" in bp["reasons"]
        assert payload["readback_plan"][0]["field"] == "bp"

    def test_plan_never_exceeds_four(self) -> None:
        payload = extract(
            "Sunita, saat mahine, das din ka, bp 150/100, weight pachpan kilo, gaon Zzzqpur",
            noise_level="high",
            asr_confidence=0.7,
        )
        assert len(payload["readback_plan"]) == 4
        assert [item["priority"] for item in payload["readback_plan"]] == [1, 2, 3, 4]

    def test_noise_and_lower_asr_add_readbacks(self) -> None:
        quiet = extract(SAMPLE_C, asr_confidence=0.7, noise_level="low")
        noisy = extract(SAMPLE_C, asr_confidence=0.7, noise_level="high")

        assert len(quiet["readback_plan"]) < len(noisy["readback_plan"])
        assert noisy["meta"]["thresholds"]["green"] == 0.92
        assert quiet["meta"]["thresholds"]["green"] == 0.85

    def test_alternatives_that_disagree_lower_confidence(self) -> None:
        payload = extract(
            SAMPLE_C,
            alternatives=[{"text": "Kavita, BP 110 by 70", "confidence": 0.7}],
        )
        assert "alternatives_disagree" in field_by_name(payload, "bp")["reasons"]

    def test_alternatives_that_agree_do_not_penalise(self) -> None:
        payload = extract(
            SAMPLE_C,
            alternatives=[{"text": "Kavita, chhe mahine, BP 120/80, weight 55 kilo"}],
        )
        assert "alternatives_disagree" not in field_by_name(payload, "bp")["reasons"]


class TestValidation:
    @pytest.mark.parametrize(
        "body",
        [
            {},
            {"transcript": ""},
            {"transcript": "   "},
            {"transcript": "hi", "lang": "fr"},
            {"transcript": "hi", "noise_level": "medium"},
            {"transcript": "hi", "asr_confidence": 1.5},
            {"transcript": "hi", "today": "not-a-date"},
            {
                "transcript": "hi",
                "alternatives": [{"text": "a"}, {"text": "b"}, {"text": "c"}, {"text": "d"}],
            },
        ],
    )
    def test_bad_input_returns_422_not_500(self, body: dict[str, Any]) -> None:
        response = client.post("/api/extract", json=body)
        assert response.status_code == 422

    @pytest.mark.parametrize("token", ["NaN", "Infinity", "-Infinity"])
    def test_non_finite_confidence_is_a_json_422(self, token: str) -> None:
        # Python's parser accepts these non-standard tokens; the validation error
        # used to echo NaN and make Starlette's JSON encoder return a 500.
        response = client.post(
            "/api/extract",
            content=f'{{"transcript": "hi", "asr_confidence": {token}}}',
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422
        assert "asr_confidence" in response.text
        assert response.headers["content-type"].startswith("application/json")

    def test_junk_transcript_is_accepted_and_empty(self) -> None:
        payload = extract("blah blah blah")
        assert payload["fields"] == []
        assert payload["readback_plan"] == []
        assert payload["danger_alerts"] == []


class TestAnswerEndpoint:
    def test_confirm(self) -> None:
        response = client.post(
            "/api/answer",
            json={
                "field": "bp",
                "current_value": {"sys": 150, "dia": 100},
                "utterance": "haan sahi hai",
                "lang": "hinglish",
            },
        )
        assert response.status_code == 200
        assert response.json() == {"intent": "confirm", "value": None, "display": None}

    def test_correct(self) -> None:
        response = client.post(
            "/api/answer",
            json={
                "field": "bp",
                "current_value": {"sys": 150, "dia": 100},
                "utterance": "nahi ek sau bees by assi",
                "lang": "hinglish",
            },
        )
        assert response.status_code == 200
        assert response.json() == {
            "intent": "correct",
            "value": {"sys": 120, "dia": 80},
            "display": "120/80",
        }

    def test_reject(self) -> None:
        response = client.post(
            "/api/answer",
            json={
                "field": "name",
                "current_value": "Sunita",
                "utterance": "galat",
                "lang": "hinglish",
            },
        )
        assert response.json()["intent"] == "reject"

    def test_unclear(self) -> None:
        response = client.post(
            "/api/answer",
            json={
                "field": "weight_kg",
                "current_value": 55.0,
                "utterance": "umm",
                "lang": "hinglish",
            },
        )
        assert response.json()["intent"] == "unclear"

    @pytest.mark.parametrize(
        "body",
        [
            {"field": "", "utterance": "haan"},
            {"field": "bp", "utterance": ""},
            {},
        ],
    )
    def test_bad_input_returns_422(self, body: dict[str, Any]) -> None:
        assert client.post("/api/answer", json=body).status_code == 422
