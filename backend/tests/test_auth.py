"""Real accounts: register, sign in, session checks, and per-owner records."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import auth as auth_module
from app.api import auth as auth_router
from app.api.records import get_store
from app.main import create_app
from app.storage import Store


def make_record(record_id: str = "visit_auth") -> dict[str, Any]:
    return {
        "id": record_id,
        "saved_at": "2026-12-08T10:00:00+00:00",
        "visit_kind": "general",
        "transcript": "sunita bp 120/80",
        "lang": "hinglish",
        "noise_level": "low",
        "asr_confidence": 0.9,
        "fields": [
            {
                "name": "name",
                "value": "Sunita",
                "display": "Sunita",
                "status": "green",
                "corrected": False,
            }
        ],
        "corrections": 0,
        "readbacks": 0,
        "alerts": [],
        "duration_ms": 10_000,
    }


@pytest.fixture
def store(tmp_path) -> Store:
    return Store(tmp_path / "auth.db")


@pytest.fixture
def client(store: Store, monkeypatch):
    monkeypatch.setenv("ASHA_REQUIRE_AUTH", "1")
    auth_module._store = store
    auth_router._store = store
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[auth_router.get_auth_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def register(client: TestClient, email: str = "asha@example.com", password: str = "secret123"):
    return client.post("/api/auth/register", json={"email": email, "password": password})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_register_login_and_me(client: TestClient) -> None:
    response = register(client)
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["email"] == "asha@example.com"
    assert "password" not in str(body).lower()

    me = client.get("/api/auth/me", headers=bearer(body["token"]))
    assert me.status_code == 200
    assert me.json()["email"] == "asha@example.com"

    signed_in = client.post(
        "/api/auth/login",
        json={"email": "ASHA@example.com", "password": "secret123"},
    )
    assert signed_in.status_code == 200
    assert signed_in.json()["user"]["id"] == body["user"]["id"]


def test_duplicate_email_and_wrong_password_are_refused(client: TestClient) -> None:
    assert register(client).status_code == 200
    assert register(client).status_code == 409
    bad = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "wrong-pass"},
    )
    assert bad.status_code == 401
    assert bad.json()["detail"] == "Email or password is incorrect"


def test_records_require_a_session(client: TestClient) -> None:
    assert client.get("/api/records").status_code == 401
    assert client.post("/api/records", json=make_record()).status_code == 401


def test_two_accounts_cannot_see_each_others_records(client: TestClient) -> None:
    first = register(client, "first@example.com").json()
    second = register(client, "second@example.com").json()

    created = client.post(
        "/api/records",
        json=make_record("owned_by_first"),
        headers=bearer(first["token"]),
    )
    assert created.status_code == 200
    assert created.json()["created"] is True

    first_list = client.get("/api/records", headers=bearer(first["token"])).json()
    second_list = client.get("/api/records", headers=bearer(second["token"])).json()
    assert [row["id"] for row in first_list["records"]] == ["owned_by_first"]
    assert second_list["records"] == []

    second_edit = client.put(
        "/api/records/owned_by_first",
        json={"summary": "not mine"},
        headers=bearer(second["token"]),
    )
    assert second_edit.json() == {"id": "owned_by_first", "updated": False}


def test_sync_and_metrics_are_scoped_by_owner(client: TestClient) -> None:
    first = register(client, "first@example.com").json()
    second = register(client, "second@example.com").json()
    headers = bearer(first["token"])

    synced = client.post(
        "/api/records/sync",
        json={"records": [make_record("sync_one")]},
        headers=headers,
    )
    assert synced.json()["accepted"] == ["sync_one"]
    assert client.get("/api/records", headers=headers).json()["count"] == 1
    assert client.get("/api/metrics", headers=headers).json()["records"] == 1
    assert (
        client.get("/api/metrics", headers=bearer(second["token"])).json()["records"]
        == 0
    )


def test_password_is_stored_only_as_a_scrypt_hash(client: TestClient, store: Store) -> None:
    register(client)
    user = store.user_by_email("asha@example.com")
    assert user is not None
    assert "secret123" not in user["password_hash"]
    assert user["password_hash"].count("$") == 1
    assert auth_module.verify_password("secret123", user["password_hash"]) is True
    assert auth_module.verify_password("wrong", user["password_hash"]) is False


def test_register_returns_a_recovery_code_and_reset_changes_the_password(
    client: TestClient, store: Store
) -> None:
    account = register(client).json()
    code = account["recovery_code"]
    assert len(code) == 9 and code[4] == "-"
    # Only a hash is stored, never the code itself.
    assert code not in str(store.user_by_email("asha@example.com"))

    old_token = account["token"]
    reset = client.post(
        "/api/auth/reset",
        json={
            "email": "asha@example.com",
            "recovery_code": code.lower().replace("-", " "),
            "new_password": "brand-new-pass",
        },
    )
    assert reset.status_code == 200
    body = reset.json()
    assert body["user"]["email"] == "asha@example.com"
    assert body["recovery_code"] != code

    # The reset reaches every device: the old token is dead and only the new
    # password signs in.
    assert client.get("/api/auth/me", headers=bearer(old_token)).status_code == 401
    old_password = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "secret123"},
    )
    assert old_password.status_code == 401
    new_password = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "brand-new-pass"},
    )
    assert new_password.status_code == 200

    # The used code is rotated: it cannot reset the account twice.
    replay = client.post(
        "/api/auth/reset",
        json={
            "email": "asha@example.com",
            "recovery_code": code,
            "new_password": "third-password",
        },
    )
    assert replay.status_code == 401


def test_reset_refuses_a_wrong_code_or_unknown_email(client: TestClient) -> None:
    register(client)
    wrong = client.post(
        "/api/auth/reset",
        json={
            "email": "asha@example.com",
            "recovery_code": "AAAA-BBBB",
            "new_password": "another-pass",
        },
    )
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Email or recovery code is incorrect"
    unknown = client.post(
        "/api/auth/reset",
        json={
            "email": "nobody@example.com",
            "recovery_code": "AAAA-BBBB",
            "new_password": "another-pass",
        },
    )
    assert unknown.status_code == 401
    # The password did not change.
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "asha@example.com", "password": "secret123"},
        ).status_code
        == 200
    )


def test_logout_invalidates_the_session(client: TestClient) -> None:
    session = register(client).json()
    headers = bearer(session["token"])
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401
