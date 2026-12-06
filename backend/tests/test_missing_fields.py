"""PROD-3: a missing name or blood pressure is asked, not left blank.

A record without a patient name or a BP is not something the worker can act on,
and only she knows the value. The ask shares the cap of four with the risky
fields, so a note that already needs four read-backs does not grow a fifth.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

TODAY = "2026-12-06"


def _extract(transcript: str) -> dict:
    response = TestClient(app).post(
        "/api/extract",
        json={
            "transcript": transcript,
            "lang": "hinglish",
            "noise_level": "low",
            "today": TODAY,
        },
    )
    assert response.status_code == 200
    return response.json()


def _asked(payload: dict) -> list[str]:
    return [item["field"] for item in payload["readback_plan"]]


def test_a_missing_name_is_asked() -> None:
    payload = _extract("BP 120 by 80, gaon Rampur")
    assert "name" not in {field["name"] for field in payload["fields"]}
    assert _asked(payload)[0] == "name"
    assert payload["readback_plan"][0]["prompt_hinglish"] == "Mareez ka naam kya hai?"


def test_a_missing_bp_is_asked() -> None:
    payload = _extract("Sunita ko bukhar hai, gaon Rampur")
    assert "bp" not in {field["name"] for field in payload["fields"]}
    assert _asked(payload)[0] == "bp"
    assert payload["readback_plan"][0]["prompt_hinglish"] == "BP kitna tha?"


def test_both_missing_asks_are_inside_the_cap() -> None:
    payload = _extract("Bukhar hai, gaon Rampur")
    asked = _asked(payload)

    assert asked[:2] == ["bp", "name"]
    assert len(asked) <= payload["meta"]["readback_cap"] == 4
    assert [item["priority"] for item in payload["readback_plan"]] == list(
        range(1, len(asked) + 1)
    )


def test_a_complete_note_is_not_asked_for_what_it_has() -> None:
    payload = _extract("Sunita ka BP 150 by 100 hai, gaon Rampur")
    prompts = [item["prompt_hinglish"] for item in payload["readback_plan"]]

    assert "BP kitna tha?" not in prompts
    assert "Mareez ka naam kya hai?" not in prompts


def test_the_kin_ask_is_not_duplicated() -> None:
    payload = _extract("ramesh bhai ki wife ka BP 130 by 90")
    asked = _asked(payload)

    assert asked.count("name") == 1
    assert payload["meta"]["kin_reference"] == {"head": "Ramesh", "relation": "wife"}
