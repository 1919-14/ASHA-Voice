"""WF-A1: care-track routing and active-track field filtering."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.llm.provider import LlmOutcome
from app.main import create_app
from app.nlp.router import allowed_fields, classify, track_for_visit_kind

client = TestClient(create_app())

ROUTER_CASES = [
    ("Sunita 7 mahine ki garbhvati hai", "ANC"),
    ("7 mahine pregnant hai", "ANC"),
    ("LMP 5 March", "ANC"),
    ("ANC visit 2", "ANC"),
    ("antenatal checkup", "ANC"),
    ("गर्भवती है", "ANC"),
    ("सात महीने की गर्भवती", "ANC"),
    ("pregnancy 6 months", "ANC"),
    ("EDD agle mahine", "ANC"),
    ("prasav ke baad checkup", "ANC"),
    ("mahine 8", "ANC"),
    ("garbhavati ko BP 120 by 80", "ANC"),
    ("ANC me aayi hai", "ANC"),
    ("pregnancy check", "ANC"),
    ("paanch mahine", "ANC"),
    ("गर्भ की जाँच", "ANC"),
    ("ANC", "ANC"),
    ("antenatal", "ANC"),
    ("9 months pregnant", "ANC"),
    ("LMP yaad hai", "ANC"),
    ("bachcha 10 din ka hai", "HBNC"),
    ("newborn ka weight 2.8", "HBNC"),
    ("baby 7 days old", "HBNC"),
    ("HBNC visit", "HBNC"),
    ("नवजात बच्चा", "HBNC"),
    ("बच्चा 3 दिन का", "HBNC"),
    ("बच्चे को बुखार", "HBNC"),
    ("baby ko dudh", "HBNC"),
    ("navjat ki jaanch", "HBNC"),
    ("din ka bachcha", "HBNC"),
    ("HBNC day 3", "HBNC"),
    ("newborn", "HBNC"),
    ("बच्ची 14 दिन की", "HBNC"),
    ("bachchi 21 din", "HBNC"),
    ("शिशु का वजन", "HBNC"),
    ("days old baby", "HBNC"),
    ("hbnc", "HBNC"),
    ("बच्चा ठीक है", "HBNC"),
    ("newborn check", "HBNC"),
    ("baby 28 days", "HBNC"),
    ("khansi 20 din", "GENERAL"),
    ("sugar 250", "GENERAL"),
    ("bukhar 102", "GENERAL"),
    ("BP 150 by 100", "GENERAL"),
    ("blood pressure high", "GENERAL"),
    ("cough 3 weeks", "GENERAL"),
    ("शुगर 210", "GENERAL"),
    ("खांसी", "GENERAL"),
    ("बुखार", "GENERAL"),
    ("बीपी 140 by 90", "GENERAL"),
    ("pressure check", "GENERAL"),
    ("general checkup", "GENERAL"),
    ("cough", "GENERAL"),
    ("sugar", "GENERAL"),
    ("fever", "GENERAL"),
    ("BP", "GENERAL"),
    ("khasi", "GENERAL"),
    ("शुगर", "GENERAL"),
    ("प्रेशर", "GENERAL"),
    ("रक्तचाप", "GENERAL"),
]


@pytest.mark.parametrize(("text", "expected"), ROUTER_CASES)
def test_router_set(text: str, expected: str) -> None:
    assert len(ROUTER_CASES) >= 60
    assert classify(text).track == expected


def test_sparse_anchor_is_enough() -> None:
    decision = classify("checkup", candidates={"pregnancy_months": object()})

    assert decision.track == "ANC"
    assert decision.reason == "anchor"
    assert decision.confidence >= 0.9


def test_baby_anchor_wins_over_generic_symptom() -> None:
    decision = classify(
        "bachche ko bukhar",
        candidates={"baby_age_days": object()},
    )

    assert decision.track == "HBNC"
    assert decision.reason == "anchor"


def test_prior_track_is_used_for_a_sparse_note() -> None:
    decision = classify("checkup", hint="HBNC")

    assert decision.track == "HBNC"
    assert decision.reason == "prior_track"
    assert decision.confidence == 1.0


def test_conflicting_tracks_become_general_and_ask() -> None:
    decision = classify("garbhvati bachcha")

    assert decision.track == "GENERAL"
    assert decision.reason == "track_ambiguous"
    assert decision.confidence < 0.5


def test_no_signal_is_general() -> None:
    decision = classify("aaj ghar gaya")

    assert decision.track == "GENERAL"
    assert decision.reason == "no_track_signal"


def test_track_field_sets_do_not_leak() -> None:
    anc = allowed_fields("ANC")
    hbnc = allowed_fields("HBNC")
    general = allowed_fields("GENERAL")

    assert "pregnancy_months" in anc
    assert "baby_age_days" not in anc
    assert "baby_age_days" in hbnc
    assert "pregnancy_months" not in hbnc
    assert "blood_sugar" in general
    assert "pregnancy_months" not in general
    # Shared identity is available everywhere.
    assert {"name", "village", "guardian_name"} <= anc & hbnc & general


def test_legacy_visit_kind_bridge() -> None:
    assert track_for_visit_kind("antenatal") == "ANC"
    assert track_for_visit_kind("newborn") == "HBNC"
    assert track_for_visit_kind("immunisation") == "GENERAL"


def _extract(payload: dict[str, object]) -> dict[str, object]:
    response = client.post("/api/extract", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def test_anc_response_does_not_contain_baby_fields() -> None:
    payload = _extract(
        {
            "transcript": "Sunita 7 mahine garbhvati hai BP 120 by 80 baby weight 3 kilo",
            "today": "2026-12-08",
            "track": "ANC",
        }
    )

    assert payload["meta"]["track"] == "ANC"
    assert payload["meta"]["track_reason"] == "prior_track"
    names = {field["name"] for field in payload["fields"]}
    assert "pregnancy_months" in names
    assert "baby_age_days" not in names
    assert "baby_weight_kg" not in names


def test_hbnc_response_hides_mothers_bp() -> None:
    payload = _extract(
        {
            "transcript": "bachcha 10 din ka hai BP 150 by 100",
            "today": "2026-12-08",
        }
    )

    assert payload["meta"]["track"] == "HBNC"
    names = {field["name"] for field in payload["fields"]}
    assert "baby_age_days" in names
    assert "bp" not in names
    assert "bp" not in {item["field"] for item in payload["readback_plan"]}


def test_explicit_track_hint_wins_for_sparse_note() -> None:
    payload = _extract({"transcript": "7 mahine", "track": "HBNC"})

    assert payload["meta"]["track"] == "HBNC"
    assert payload["meta"]["track_reason"] == "prior_track"
    assert "pregnancy_months" not in {field["name"] for field in payload["fields"]}


def test_ambiguous_note_asks_track_inside_the_cap() -> None:
    payload = _extract(
        {
            "transcript": "garbhvati bachcha BP 120 by 80",
            "today": "2026-12-08",
        }
    )

    assert payload["meta"]["track"] == "GENERAL"
    assert payload["meta"]["track_reason"] == "track_ambiguous"
    assert payload["readback_plan"][0]["field"] == "track"
    assert payload["readback_plan"][0]["prompt_hinglish"] == (
        "Garbhvati hai ya bachcha?"
    )
    assert len(payload["readback_plan"]) <= 4


def test_ambiguous_note_with_no_fields_still_asks_track() -> None:
    payload = _extract({"transcript": "garbhvati bachcha"})

    assert payload["fields"] == []
    assert payload["meta"]["track_reason"] == "track_ambiguous"
    assert [item["field"] for item in payload["readback_plan"]] == ["track"]


def test_llm_cannot_reintroduce_fields_from_another_track(monkeypatch) -> None:
    class FakeProvider:
        def extract(self, transcript: str, *, today: object, lang: str) -> LlmOutcome:
            return LlmOutcome(
                status="ok",
                values={
                    "bp": {"sys": 150, "dia": 100},
                    "pregnancy_months": 7,
                },
            )

    monkeypatch.setattr("app.api.extract.get_llm", lambda: FakeProvider())
    payload = _extract(
        {"transcript": "bachcha 10 din ka hai", "today": "2026-12-08"}
    )

    assert payload["meta"]["track"] == "HBNC"
    assert payload["meta"]["engine"] == "rules+llm"
    names = {field["name"] for field in payload["fields"]}
    assert "baby_age_days" in names
    assert "bp" not in names
    assert "pregnancy_months" not in names
    assert "bp" not in {item["field"] for item in payload["readback_plan"]}
