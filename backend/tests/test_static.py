"""Serving the built frontend from FastAPI is opt-in and off by default."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import STATIC_DIR_ENV, create_app


def test_root_is_not_served_without_the_variable(monkeypatch: pytest.MonkeyPatch) -> None:
    """The compose setup serves the frontend from nginx; FastAPI must not take `/`."""
    monkeypatch.delenv(STATIC_DIR_ENV, raising=False)

    client = TestClient(create_app())

    assert client.get("/").status_code == 404
    assert client.get("/api/health").status_code == 200


def test_root_serves_the_built_app_when_configured(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "index.html").write_text(
        "<!doctype html><title>ASHA-Voice</title>", encoding="utf-8"
    )
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "app.js").write_text("console.log('ok')", encoding="utf-8")

    monkeypatch.setenv(STATIC_DIR_ENV, str(tmp_path))
    client = TestClient(create_app())

    home = client.get("/")
    assert home.status_code == 200
    assert "ASHA-Voice" in home.text
    # A stale shell would keep pointing at old hashed assets after a deploy.
    assert home.headers["cache-control"] == "no-cache, must-revalidate"

    assert client.get("/assets/app.js").status_code == 200
    assert client.get("/api/health").status_code == 200


def test_api_paths_are_never_swallowed_by_the_spa_fallback(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "index.html").write_text("<title>ASHA-Voice</title>", encoding="utf-8")

    monkeypatch.setenv(STATIC_DIR_ENV, str(tmp_path))
    client = TestClient(create_app())

    assert client.get("/api/does-not-exist").status_code == 404


def test_a_client_route_falls_back_to_index(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "index.html").write_text("<title>ASHA-Voice</title>", encoding="utf-8")

    monkeypatch.setenv(STATIC_DIR_ENV, str(tmp_path))
    client = TestClient(create_app())

    response = client.get("/some/client/route")

    assert response.status_code == 200
    assert "ASHA-Voice" in response.text
    assert response.headers["cache-control"] == "no-cache, must-revalidate"


def test_a_missing_directory_is_ignored(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(STATIC_DIR_ENV, str(tmp_path / "nope"))

    client = TestClient(create_app())

    assert client.get("/").status_code == 404
