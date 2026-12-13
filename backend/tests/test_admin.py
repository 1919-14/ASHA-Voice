"""Admin credentials, sessions, and the metadata-only overview."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import admin as admin_module
from app import auth as auth_module
from app.api import admin as admin_router
from app.api import auth as auth_router
from app.api.records import get_store
from app.main import create_app
from app.storage import Store

ADMIN_EMAIL = "owner@example.com"
ADMIN_PASSWORD = "admin-secret-123"


def make_record(record_id: str = "admin_visit") -> dict[str, Any]:
    return {
        "id": record_id,
        "saved_at": "2026-12-08T10:00:00+00:00",
        "visit_kind": "general",
        "transcript": "sunita bp 120/80",
        "lang": "hinglish",
        "noise_level": "low",
        "fields": [
            {
                "name": "name",
                "value": "Sunita",
                "display": "Sunita",
                "status": "green",
                "corrected": False,
            }
        ],
    }


@pytest.fixture
def store(tmp_path) -> Store:
    return Store(tmp_path / "admin.db")


@pytest.fixture
def client(store: Store, monkeypatch):
    monkeypatch.setenv("ASHA_REQUIRE_AUTH", "1")
    monkeypatch.setenv(admin_module.ADMIN_EMAIL_ENV, ADMIN_EMAIL)
    monkeypatch.setenv(admin_module.ADMIN_PASSWORD_ENV, ADMIN_PASSWORD)
    auth_module._store = store
    auth_router._store = store
    admin_module._store = store
    admin_router._store = store
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[auth_router.get_auth_store] = lambda: store
    app.dependency_overrides[admin_router.get_admin_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register(client: TestClient, email: str = "asha@example.com") -> dict[str, Any]:
    response = client.post(
        "/api/auth/register", json={"email": email, "password": "secret123"}
    )
    assert response.status_code == 200
    return response.json()


def admin_login(client: TestClient) -> str:
    response = client.post(
        "/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200
    return response.json()["token"]


def test_admin_is_disabled_without_environment_credentials(
    client: TestClient, monkeypatch
) -> None:
    monkeypatch.delenv(admin_module.ADMIN_EMAIL_ENV)
    monkeypatch.delenv(admin_module.ADMIN_PASSWORD_ENV)
    login = client.post(
        "/api/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    )
    assert login.status_code == 503
    assert client.get("/api/admin/overview").status_code == 503


def test_admin_login_rejects_wrong_credentials_and_worker_tokens(
    client: TestClient,
) -> None:
    wrong = client.post(
        "/api/admin/login", json={"email": ADMIN_EMAIL, "password": "wrong-password"}
    )
    assert wrong.status_code == 401

    worker = register(client)
    assert client.get("/api/admin/overview", headers=bearer(worker["token"])).status_code == 401


def test_admin_overview_has_accounts_and_activity_but_no_clinical_payload(
    client: TestClient,
) -> None:
    worker = register(client, "fieldworker@example.com")
    saved = client.post(
        "/api/records", json=make_record(), headers=bearer(worker["token"])
    )
    assert saved.json()["created"] is True

    token = admin_login(client)
    response = client.get("/api/admin/overview", headers=bearer(token))
    assert response.status_code == 200
    body = response.json()

    assert body["totals"]["accounts"] == 1
    assert body["totals"]["records"] == 1
    assert body["accounts"][0]["email"] == "fieldworker@example.com"
    assert body["accounts"][0]["record_count"] == 1
    kinds = {event["kind"] for event in body["accounts"][0]["recent_events"]}
    assert {"account_created", "login", "record_saved"} <= kinds
    assert any(event["email"] == "fieldworker@example.com" for event in body["recent_events"])

    # The dashboard is metadata only: no transcript, patient name, RCH ID or location.
    text = response.text
    for forbidden in ("sunita", "transcript", "rch", "latitude", "longitude", "secret123"):
        assert forbidden not in text.lower()


def test_admin_logout_invalidates_only_the_admin_session(client: TestClient) -> None:
    worker = register(client)
    token = admin_login(client)
    headers = bearer(token)
    assert client.get("/api/admin/overview", headers=headers).status_code == 200

    assert client.post("/api/admin/logout", headers=headers).status_code == 200
    assert client.get("/api/admin/overview", headers=headers).status_code == 401
    # A worker session is not affected by an admin sign-out.
    assert client.get("/api/auth/me", headers=bearer(worker["token"])).status_code == 200


def test_admin_can_reset_a_worker_password(client: TestClient) -> None:
    worker = register(client, "locked@example.com")
    token = admin_login(client)
    response = client.post(
        f"/api/admin/accounts/{worker['user']['id']}/password",
        json={"password": "unlocked-pass"},
        headers=bearer(token),
    )
    assert response.status_code == 200
    assert response.json() == {"id": worker["user"]["id"], "updated": True}

    # The old session is gone and only the admin-set password works.
    assert client.get("/api/auth/me", headers=bearer(worker["token"])).status_code == 401
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "locked@example.com", "password": "secret123"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "locked@example.com", "password": "unlocked-pass"},
        ).status_code
        == 200
    )


def test_admin_password_reset_needs_an_admin_and_a_real_account(
    client: TestClient,
) -> None:
    worker = register(client)
    assert (
        client.post(
            f"/api/admin/accounts/{worker['user']['id']}/password",
            json={"password": "unlocked-pass"},
        ).status_code
        == 401
    )
    token = admin_login(client)
    missing = client.post(
        "/api/admin/accounts/user_missing/password",
        json={"password": "unlocked-pass"},
        headers=bearer(token),
    )
    assert missing.status_code == 404
