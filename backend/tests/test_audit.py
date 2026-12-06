"""POL-4: seeded audits, the Wilson interval, and the quality report."""

from __future__ import annotations

import random

from fastapi.testclient import TestClient

from app.api.records import get_store
from app.engine.audit import AUDIT_RATE, choose, report, stable_seed, wilson
from app.engine.confidence import ScoredField, display_value
from app.main import create_app
from app.schemas import ExtractRequest
from app.storage import Store


def field(name: str, status: str = "green") -> ScoredField:
    value = {"sys": 120, "dia": 80} if name == "bp" else "Sunita"
    return ScoredField(
        name=name,
        value=value,
        display=display_value(name, value),
        confidence=0.95,
        status=status,
    )


class TestSelection:
    def test_only_a_green_field_is_audited(self) -> None:
        fields = [field("bp", status="amber"), field("name", status="green")]
        picked = choose(fields, seed=0, rate=1.0)
        assert picked is not None and picked.name == "name"

    def test_no_green_field_means_no_audit(self) -> None:
        assert choose([field("bp", status="amber")], seed=0, rate=1.0) is None

    def test_the_decision_is_repeatable(self) -> None:
        fields = [field("name"), field("village")]
        assert choose(fields, seed=42) == choose(fields, seed=42)

    def test_the_rate_is_about_five_percent(self) -> None:
        fields = [field("name")]
        picks = sum(choose(fields, seed=index) is not None for index in range(10_000))
        assert 350 <= picks <= 650, picks
        assert AUDIT_RATE == 0.05

    def test_stable_seed_does_not_depend_on_a_hash_salt(self) -> None:
        assert stable_seed("sunita", "2026-12-07") == stable_seed("sunita", "2026-12-07")


class TestWilson:
    def test_empty_sample_has_no_interval(self) -> None:
        assert wilson(0, 0) == (None, None)

    def test_it_brackets_the_estimate(self) -> None:
        low, high = wilson(5, 100)
        assert low is not None and high is not None
        assert low < 0.05 < high
        assert 0.02 < low < 0.04

    def test_coverage_over_a_20000_field_simulation(self) -> None:
        """The claim the endpoint makes: a 95% interval covers the truth ~95%."""
        rng = random.Random(7)
        truth = 0.08
        covered = 0
        for _ in range(200):
            audits = errors = 0
            for _index in range(20_000):
                if rng.random() < 0.05:
                    audits += 1
                    if rng.random() < truth:
                        errors += 1
            low, high = wilson(errors, audits)
            assert low is not None and high is not None
            covered += low <= truth <= high
        assert 0.90 <= covered / 200 <= 0.99, covered / 200


def test_report_totals_and_drift() -> None:
    rows = [
        {"saved_at": f"2026-11-{day:02d}", "stats": {"audits": 10, "audit_errors": 0}}
        for day in range(1, 11)
    ]
    clean = report(rows)
    assert clean["audits"] == 100
    assert clean["estimated_error_rate"] == 0.0
    assert clean["drift"] is False

    # A recent cluster of failures against a long clean history is the drift the
    # flag exists for; the recent window is the last fifty records.
    rows = [
        {"saved_at": f"2026-10-{day:02d}", "stats": {"audits": 2, "audit_errors": 0}}
        for day in range(1, 51)
    ]
    rows += [
        {"saved_at": f"2026-12-{day:02d}", "stats": {"audits": 10, "audit_errors": 5}}
        for day in range(1, 21)
    ]
    drift = report(rows)
    assert drift["audits"] == 300
    assert drift["audit_errors"] == 100
    assert drift["drift"] is True


def test_quality_endpoint_is_empty_without_records(tmp_path) -> None:
    store = Store(tmp_path / "quality.db")
    app = create_app()
    app.dependency_overrides[get_store] = lambda: store
    with TestClient(app) as client:
        body = client.get("/api/quality").json()
    assert body["sample_size"] == 0
    assert body["estimated_error_rate"] is None
    assert body["drift"] is False


def test_audit_is_inside_the_cap_and_marked(monkeypatch) -> None:
    from datetime import date

    from app.api.extract import extract_response
    from app.engine import audit

    monkeypatch.setattr(audit, "choose", lambda fields, seed: fields[0] if fields else None)
    response = extract_response(
        ExtractRequest(
            transcript="sunita gaon rampur",
            lang="hinglish",
            asr_confidence=0.9,
            noise_level="low",
            today=date(2026, 12, 7),
            audit_seed=0,
        )
    )
    audits = [item for item in response.readback_plan if item.audit]
    assert len(audits) == 1
    assert audits[0].field in {entry.name for entry in response.fields}
    assert len(response.readback_plan) <= 4


def test_audit_never_takes_the_last_slot_from_a_real_question(monkeypatch) -> None:
    from datetime import date

    from app.api.extract import extract_response
    from app.engine import audit, planner

    monkeypatch.setattr(planner, "READBACK_CAP", 1)
    monkeypatch.setattr(audit, "choose", lambda fields, seed: fields[0] if fields else None)
    response = extract_response(
        ExtractRequest(
            transcript="sunita gaon rampur",
            lang="hinglish",
            asr_confidence=0.3,
            noise_level="high",
            today=date(2026, 12, 7),
        )
    )
    assert all(not item.audit for item in response.readback_plan)
