"""Contract tests for the GLiNER Space service, using a fake model.

No torch, no network, no keys: the point is the HTTP contract and the auth and
timeout behaviour, not the model's accuracy.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from asha_gliner import main


class FakeModel:
    def __init__(self) -> None:
        self.calls: list[tuple[str, list[str]]] = []

    def extract_entities(self, text, labels, include_confidence=False, include_spans=False):
        self.calls.append((text, list(labels)))
        return {
            "entities": {
                "patient_name": [{"text": "sunita", "start": 10, "end": 16, "confidence": 0.9}],
                "condition": [{"text": "sugar", "start": 24, "end": 29, "confidence": 0.8}],
            }
        }


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("GLINER_API_KEY", "test-key")
    # Never download the real checkpoint in a test environment.
    monkeypatch.setattr(main, "load_model", lambda: None)
    main._state["model"] = FakeModel()
    main._state["error"] = None
    return TestClient(main.app)


def _headers(key: str = "test-key") -> dict[str, str]:
    return {"X-API-Key": key}


def test_health_reports_the_pinned_model_without_auth(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["model"] == "fastino/gliner2.5-multi-v1"
    assert body["model_loaded"] is True


def test_extract_requires_a_key(client):
    assert client.post("/extract", json={"text": "mera naam sunita hai"}).status_code == 401
    assert (
        client.post("/extract", json={"text": "x"}, headers=_headers("wrong")).status_code
        == 401
    )


def test_extract_returns_spans_and_latency(client):
    response = client.post(
        "/extract",
        json={"text": "mera naam sunita hai aur mujhe sugar hai"},
        headers=_headers(),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["entities"]["patient_name"][0]["text"] == "sunita"
    assert body["latency_ms"] >= 0


def test_extract_rejects_an_over_long_transcript(client):
    response = client.post("/extract", json={"text": "a" * 1001}, headers=_headers())
    assert response.status_code == 422


def test_warm_is_authenticated_and_runs_one_inference(client):
    assert client.post("/warm").status_code == 401
    body = client.post("/warm", headers=_headers()).json()
    assert body["status"] == "ok"
    assert body["latency_ms"] >= 0


def test_a_request_without_a_loaded_model_is_503_not_a_crash(client):
    main._state["model"] = None
    main._state["error"] = "model still loading"
    response = client.post("/extract", json={"text": "x"}, headers=_headers())
    assert response.status_code == 503
