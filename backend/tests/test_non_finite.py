"""NaN/Infinity must be rejected, never stored or echoed as invalid JSON.

Python's JSON reader accepts the non-standard tokens NaN/Infinity, but Starlette's
writer does not. A validation error that echoes NaN used to become a 500, and the
record schema used to accept NaN (SQLite silently turned it into NULL).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def post_raw(path: str, body: dict[str, Any]) -> Any:
    return client.post(
        path,
        content=json.dumps(body),
        headers={"Content-Type": "application/json"},
    )


def test_validation_error_containing_nan_is_json_422() -> None:
    response = client.post(
        "/api/extract",
        content='{"transcript": "hi", "asr_confidence": NaN}',
        headers={"Content-Type": "application/json"},
    )

    assert response.status_code == 422
    assert response.headers["content-type"].startswith("application/json")
    assert response.json()["detail"][0]["loc"] == ["body", "asr_confidence"]


@pytest.mark.parametrize(
    ("path", "body"),
    [
        (
            "/api/answer",
            {"field": "bp", "current_value": {"sys": float("nan")}, "utterance": "120"},
        ),
        ("/api/danger", {"fields": {"bp": {"sys": float("nan"), "dia": 80}}}),
        ("/api/summarize", {"fields": {"weight_kg": float("inf")}}),
        (
            "/api/records",
            {
                "id": "nan-record",
                "saved_at": "2026-12-07T00:00:00+00:00",
                "asr_confidence": float("nan"),
                "fields": [{"name": "bp", "value": {"sys": float("nan")}, "display": "—"}],
            },
        ),
    ],
)
def test_non_finite_values_are_rejected(path: str, body: dict[str, Any]) -> None:
    response = post_raw(path, body)

    assert response.status_code == 422, response.text
    assert response.headers["content-type"].startswith("application/json")
