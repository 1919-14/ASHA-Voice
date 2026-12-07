"""Record sync: idempotency, per-record validation, and metrics that match a hand count."""

from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.records import get_store
from app.main import create_app
from app.storage import Store


def make_record(**overrides: Any) -> dict[str, Any]:
    record: dict[str, Any] = {
        "id": "visit_abc",
        "saved_at": "2026-11-29T01:00:00+00:00",
        "visit_kind": "antenatal",
        "transcript": "sunita 7 mahine bp 150/100",
        "lang": "hinglish",
        "noise_level": "low",
        "asr_confidence": 0.81,
        "fields": [
            {
                "name": "name",
                "value": "Sunita",
                "display": "Sunita",
                "status": "green",
                "corrected": False,
            },
            {
                "name": "bp",
                "value": {"sys": 150, "dia": 100},
                "display": "150/100",
                "status": "green",
                "corrected": True,
            },
        ],
        "corrections": 1,
        "readbacks": 1,
        "alerts": ["preg_high_bp_headache"],
        "duration_ms": 40_000,
    }
    record.update(overrides)
    return record


@pytest.fixture
def store(tmp_path) -> Store:
    return Store(tmp_path / "records.db")


@pytest.fixture
def client(store: Store):
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


class TestCreate:
    def test_stores_a_record_and_lists_it(self, client: TestClient) -> None:
        created = client.post("/api/records", json=make_record())
        assert created.status_code == 200
        assert created.json() == {"id": "visit_abc", "created": True}

        listing = client.get("/api/records").json()
        assert listing["count"] == 1
        stored = listing["records"][0]
        assert stored["id"] == "visit_abc"
        assert stored["visit_kind"] == "antenatal"
        assert stored["asr_confidence"] == pytest.approx(0.81)

    def test_keeps_fields_and_alerts_intact(self, client: TestClient) -> None:
        client.post("/api/records", json=make_record())

        stored = client.get("/api/records").json()["records"][0]
        assert stored["alerts"] == ["preg_high_bp_headache"]
        assert stored["fields"][1] == {
            "name": "bp",
            "value": {"sys": 150, "dia": 100},
            "display": "150/100",
            "status": "green",
            "corrected": True,
        }

    def test_an_old_record_without_a_summary_gets_the_template(self, client: TestClient) -> None:
        # Records saved before summaries existed have an empty column. The list must
        # not show a card with no summary at all.
        client.post("/api/records", json=make_record())

        stored = client.get("/api/records").json()["records"][0]
        assert "Sunita" in stored["summary"]
        assert "BP 150/100" in stored["summary"]

    def test_the_same_id_twice_is_not_two_records(self, client: TestClient) -> None:
        first = client.post("/api/records", json=make_record()).json()
        second = client.post("/api/records", json=make_record()).json()

        assert first["created"] is True
        assert second["created"] is False
        assert client.get("/api/records").json()["count"] == 1

    def test_parallel_duplicate_saves_are_atomic(self, store: Store) -> None:
        # SELECT-then-INSERT let two syncs of the same id both pass the check and
        # one returned 500 from the UNIQUE constraint. The insert must be the check.
        workers = 24
        barrier = threading.Barrier(workers)

        def save_same(_: int) -> bool:
            barrier.wait(timeout=5)
            return store.save(make_record(id="race"))

        with ThreadPoolExecutor(max_workers=workers) as pool:
            created = list(pool.map(save_same, range(workers)))

        assert sum(created) == 1
        assert [record["id"] for record in store.records()] == ["race"]

    def test_an_invalid_timestamp_is_rejected(self, client: TestClient) -> None:
        response = client.post("/api/records", json=make_record(saved_at="yesterday"))

        assert response.status_code == 422

    def test_negative_counts_are_rejected(self, client: TestClient) -> None:
        response = client.post("/api/records", json=make_record(corrections=-1))

        assert response.status_code == 422

    def test_a_missing_id_is_rejected(self, client: TestClient) -> None:
        payload = make_record()
        payload.pop("id")

        assert client.post("/api/records", json=payload).status_code == 422


class TestSync:
    def test_accepts_valid_records_and_rejects_the_rest_with_reasons(
        self, client: TestClient
    ) -> None:
        response = client.post(
            "/api/records/sync",
            json={
                "records": [
                    make_record(id="visit_one"),
                    make_record(id="visit_bad", saved_at="not-a-date"),
                    {"id": "visit_empty", "saved_at": "2026-11-29T01:00:00+00:00"},
                ]
            },
        )

        assert response.status_code == 200
        body = response.json()
        assert body["accepted"] == ["visit_one", "visit_empty"]
        assert len(body["rejected"]) == 1
        assert body["rejected"][0]["id"] == "visit_bad"
        assert "ISO-8601" in " ".join(body["rejected"][0]["reasons"])

    def test_one_bad_record_does_not_sink_the_batch(self, client: TestClient) -> None:
        client.post(
            "/api/records/sync",
            json={"records": [make_record(id="a"), {"nope": True}, make_record(id="b")]},
        )

        listing = client.get("/api/records").json()
        assert sorted(record["id"] for record in listing["records"]) == ["a", "b"]

    def test_syncing_twice_accepts_both_and_stores_one(self, client: TestClient) -> None:
        payload = {"records": [make_record(id="visit_same")]}

        first = client.post("/api/records/sync", json=payload).json()
        second = client.post("/api/records/sync", json=payload).json()

        assert first["accepted"] == ["visit_same"]
        assert second["accepted"] == ["visit_same"]
        assert client.get("/api/records").json()["count"] == 1

    def test_an_empty_batch_is_fine(self, client: TestClient) -> None:
        response = client.post("/api/records/sync", json={"records": []})

        assert response.json() == {"accepted": [], "rejected": []}


class TestMetrics:
    def test_matches_a_hand_calculation(self, client: TestClient) -> None:
        """
        Two records, counted by hand:
          fields            2 + 2                                    = 4
          auto accepted     green and not corrected: r1 name + r2 name = 2
          readbacks         1 + 2                                    = 3
          corrections       1 + 0                                    = 1
          visits with danger 1
          durations         40000 and 20000 -> median 30000 -> 30.0 s
        """
        client.post("/api/records", json=make_record(id="r1"))
        client.post(
            "/api/records",
            json=make_record(
                id="r2",
                saved_at="2026-11-29T02:00:00+00:00",
                fields=[
                    {
                        "name": "name",
                        "value": "Meena",
                        "display": "Meena",
                        "status": "green",
                        "corrected": False,
                    },
                    {
                        "name": "baby_age_days",
                        "value": 10,
                        "display": "10",
                        "status": "amber",
                        "corrected": False,
                    },
                ],
                corrections=0,
                readbacks=2,
                alerts=[],
                duration_ms=20_000,
            ),
        )

        metrics = client.get("/api/metrics").json()

        assert metrics == {
            "records": 2,
            "fields": 4,
            "fields_auto_accepted": 2,
            "fields_readback": 3,
            "corrections": 1,
            "visits_with_danger": 1,
            "median_seconds": 30.0,
        }

    def test_empty_database_reports_zero_and_no_median(self, client: TestClient) -> None:
        metrics = client.get("/api/metrics").json()

        assert metrics["records"] == 0
        assert metrics["median_seconds"] is None

    def test_records_without_duration_do_not_break_the_median(self, client: TestClient) -> None:
        client.post("/api/records", json=make_record(id="timed", duration_ms=10_000))
        client.post("/api/records", json=make_record(id="untimed", duration_ms=None))

        assert client.get("/api/metrics").json()["median_seconds"] == 10.0


class TestStorage:
    def test_records_are_newest_first(self, client: TestClient) -> None:
        client.post(
            "/api/records",
            json=make_record(id="old", saved_at="2026-11-01T00:00:00+00:00"),
        )
        client.post(
            "/api/records",
            json=make_record(id="new", saved_at="2026-11-29T00:00:00+00:00"),
        )

        ids = [record["id"] for record in client.get("/api/records").json()["records"]]
        assert ids == ["new", "old"]

    def test_data_survives_a_new_store_on_the_same_file(self, tmp_path) -> None:
        path = tmp_path / "shared.db"
        first = Store(path)
        first.save(make_record(id="kept"))

        second = Store(path)
        assert [record["id"] for record in second.records()] == ["kept"]


class TestOpenIssues:
    """OPEN-1/OPEN-2: the episodic list survives a sync and can be closed."""

    ISSUE = {
        "code": "fever",
        "opened_at": "2026-12-05",
        "missing_fields": ["temp_c"],
        "status": "open",
    }

    def test_a_synced_record_keeps_and_returns_open_issues(
        self, client: TestClient
    ) -> None:
        client.post("/api/records", json=make_record(open_issues=[self.ISSUE]))

        stored = client.get("/api/records").json()["records"][0]
        assert stored["open_issues"] == [self.ISSUE]

    def test_a_record_saved_before_open_issues_reads_as_empty(self, store: Store) -> None:
        store.save(make_record(id="old"))

        assert store.records()[0]["open_issues"] == []

    def test_the_records_screen_can_cure_a_condition_and_an_issue(
        self, client: TestClient
    ) -> None:
        client.post(
            "/api/records",
            json=make_record(
                conditions_active=["diabetes", "hypertension"],
                open_issues=[self.ISSUE],
            ),
        )

        edited = client.put(
            "/api/records/visit_abc",
            json={"conditions_active": ["hypertension"], "open_issues": []},
        )
        assert edited.status_code == 200

        stored = client.get("/api/records").json()["records"][0]
        assert stored["conditions_active"] == ["hypertension"]
        assert stored["open_issues"] == []

    def test_omitted_lists_are_left_alone(self, client: TestClient) -> None:
        client.post(
            "/api/records",
            json=make_record(open_issues=[self.ISSUE]),
        )

        client.put("/api/records/visit_abc", json={"summary": "bas"})

        stored = client.get("/api/records").json()["records"][0]
        assert stored["open_issues"] == [self.ISSUE]
        assert stored["summary"] == "bas"
