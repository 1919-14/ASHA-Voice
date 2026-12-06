"""FIX-2: a browser confidence of 0 means "missing", not "certainly wrong".

Chrome's recogniser returns confidence 0 when it has no score for an utterance.
Passing that through made every field amber or red on a note that was extracted
cleanly, which then cost read-backs the worker did not need.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

TRANSCRIPT = "Sunita ka BP 150 by 100 hai, gaon Rampur, agli baar 12 December"


def _extract(asr_confidence: float | None) -> dict:
    body: dict[str, object] = {
        "transcript": TRANSCRIPT,
        "lang": "hinglish",
        "noise_level": "low",
        "today": "2026-12-06",
    }
    if asr_confidence is not None:
        body["asr_confidence"] = asr_confidence
    response = TestClient(app).post("/api/extract", json=body)
    assert response.status_code == 200
    return response.json()


def test_zero_confidence_is_the_same_as_no_confidence() -> None:
    with_zero = _extract(0.0)
    without = _extract(None)

    assert [(f["name"], f["status"], f["confidence"]) for f in with_zero["fields"]] == [
        (f["name"], f["status"], f["confidence"]) for f in without["fields"]
    ]


def test_zero_confidence_does_not_make_every_field_unsure() -> None:
    payload = _extract(0.0)
    statuses = [field["status"] for field in payload["fields"]]

    assert "green" in statuses, statuses
    assert "red" not in statuses, statuses


def test_the_default_confidence_is_documented_and_used() -> None:
    from app.engine.config import DEFAULT_ASR_CONFIDENCE

    payload = _extract(0.0)
    # A zero must behave exactly like the documented default, which proves the
    # default was substituted rather than the zero being scored as certainty.
    defaulted = _extract(DEFAULT_ASR_CONFIDENCE)
    assert [f["status"] for f in payload["fields"]] == [
        f["status"] for f in defaulted["fields"]
    ]
    assert [f["confidence"] for f in payload["fields"]] == [
        f["confidence"] for f in defaulted["fields"]
    ]
    assert DEFAULT_ASR_CONFIDENCE > 0
