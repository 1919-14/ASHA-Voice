"""The health endpoint is the contract the compose healthcheck depends on."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def test_health_returns_exact_contract_body() -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "0.3.0"}


def test_health_is_served_under_api_prefix() -> None:
    """nginx forwards /api/ unchanged, so an unprefixed route would never be hit."""
    assert client.get("/api/health").status_code == 200
    assert client.get("/health").status_code == 404


def test_health_needs_no_configuration(monkeypatch) -> None:
    """The app must start with zero environment variables."""
    monkeypatch.delenv("ASHA_DB_PATH", raising=False)

    response = TestClient(create_app()).get("/api/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
