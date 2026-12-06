"""FED-2: k-anonymous publishing of simulated noisy counts."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.api import fed
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean() -> None:
    fed.reset()


def send(device: str, counts: dict[str, int], kind: str = "field") -> None:
    response = client.post(
        "/api/fed/report",
        json={
            "device_id": device,
            "epsilon": 1.0,
            "entries": [
                {"key": key, "kind": kind, "count": value}
                for key, value in counts.items()
            ],
        },
    )
    assert response.status_code == 200


def test_an_entry_below_k_devices_is_not_published() -> None:
    send("a", {"blood_sugar": 2})
    send("b", {"blood_sugar": 3})
    body = client.get("/api/fed/lexicon").json()
    assert body["devices"] == 2
    assert body["entries"] == []


def test_an_entry_at_k_devices_is_published() -> None:
    for device in ("a", "b", "c"):
        send(device, {"blood_sugar": 2})
    body = client.get("/api/fed/lexicon").json()
    assert body["entries"] == [
        {"key": "blood_sugar", "kind": "field", "devices": 3, "count": 6}
    ]


def test_a_device_report_replaces_its_earlier_one() -> None:
    send("a", {"blood_sugar": 2})
    send("a", {"blood_sugar": 7})
    for device in ("b", "c"):
        send(device, {"blood_sugar": 1})
    body = client.get("/api/fed/lexicon").json()
    assert body["entries"][0]["devices"] == 3
    assert body["entries"][0]["count"] == 9


def test_kind_is_part_of_the_key() -> None:
    for device in ("a", "b", "c"):
        send(device, {"Rampur": 1}, kind="village")
    send("a", {"Rampur": 1}, kind="name")
    body = client.get("/api/fed/lexicon").json()
    assert [(entry["kind"], entry["devices"]) for entry in body["entries"]] == [
        ("village", 3)
    ]


def test_k_is_bounded_and_configurable() -> None:
    for device in ("a", "b"):
        send(device, {"bp": 1})
    assert client.get("/api/fed/lexicon?k=2").json()["entries"][0]["devices"] == 2
    assert client.get("/api/fed/lexicon?k=1").status_code == 422
    assert client.get("/api/fed/lexicon?k=11").status_code == 422


def test_the_response_says_it_is_simulated() -> None:
    body = client.get("/api/fed/lexicon").json()
    assert "no secure aggregation" in body["note"]
