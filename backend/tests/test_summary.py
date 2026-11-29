"""Visit summaries and record edits."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api import summary as summary_api
from app.api.records import get_store
from app.main import create_app
from app.storage import Store
from app.summary import local_summary

FIELDS = {
    "name": "Sunita",
    "village": "Rampur",
    "bp": {"sys": 150, "dia": 100},
    "pregnancy_months": 7,
    "symptoms": ["headache"],
}


class FakeModel:
    name = "fake"

    def summarize(self, fields, *, transcript="", lang="hinglish") -> str | None:
        return "Sunita ko BP 150/100 mila. Sar dard hai."


class FailingModel:
    name = "fake"

    def summarize(self, fields, *, transcript="", lang="hinglish") -> str | None:
        return None


def test_local_summary_names_the_person_and_the_values() -> None:
    text = local_summary(FIELDS, "antenatal")
    assert "Sunita" in text
    assert "Rampur" in text
    assert "BP 150/100" in text
    assert "7 months pregnant" in text
    assert "sar dard" in text


def test_local_summary_without_fields_still_reads() -> None:
    assert local_summary({}, "general").endswith("No measurements were recorded.")


def test_summary_endpoint_without_a_key_uses_the_template() -> None:
    client = TestClient(create_app())
    response = client.post(
        "/api/summarize",
        json={"fields": FIELDS, "visit_kind": "antenatal", "lang": "hinglish"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["engine"] == "rules"
    assert payload["llm_status"] == "disabled"
    assert "BP 150/100" in payload["summary"]


def test_summary_endpoint_uses_the_model_when_it_answers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(summary_api, "get_llm", lambda: FakeModel())
    client = TestClient(create_app())
    payload = client.post(
        "/api/summarize", json={"fields": FIELDS, "visit_kind": "antenatal"}
    ).json()
    assert payload["engine"] == "rules+llm"
    assert payload["summary"].startswith("Sunita ko BP")


def test_summary_falls_back_when_the_model_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(summary_api, "get_llm", lambda: FailingModel())
    client = TestClient(create_app())
    payload = client.post(
        "/api/summarize", json={"fields": FIELDS, "visit_kind": "antenatal"}
    ).json()
    assert payload["engine"] == "rules"
    assert "BP 150/100" in payload["summary"]


def test_a_record_can_be_stored_with_summary_and_edited(tmp_path) -> None:
    store = Store(tmp_path / "records.db")
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    client = TestClient(app)

    record: dict[str, Any] = {
        "id": "visit-1",
        "saved_at": "2026-11-29T10:00:00+00:00",
        "visit_kind": "antenatal",
        "transcript": "sunita ka bp 150/100",
        "fields": [
            {
                "name": "bp",
                "value": {"sys": 150, "dia": 100},
                "display": "150/100",
                "status": "amber",
                "corrected": False,
            }
        ],
        "summary": "Sunita ko BP 150/100 mila.",
    }
    assert client.post("/api/records", json=record).status_code == 200

    edited = client.put(
        "/api/records/visit-1",
        json={
            "fields": [
                {
                    "name": "bp",
                    "value": {"sys": 140, "dia": 90},
                    "display": "140/90",
                    "status": "green",
                    "corrected": True,
                }
            ],
            "summary": "Sudhaar: BP 140/90.",
            "corrections": 1,
        },
    )
    assert edited.status_code == 200
    assert edited.json() == {"id": "visit-1", "updated": True}

    stored = client.get("/api/records").json()["records"][0]
    assert stored["summary"] == "Sudhaar: BP 140/90."
    assert stored["fields"][0]["display"] == "140/90"
    assert stored["corrections"] == 1


def test_editing_an_unknown_record_reports_not_updated(tmp_path) -> None:
    store = Store(tmp_path / "records.db")
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    response = TestClient(app).put("/api/records/missing", json={"summary": "x"})
    assert response.json() == {"id": "missing", "updated": False}
