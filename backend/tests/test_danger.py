"""POST /api/danger: the rules must see the confirmed values, not the first hearing."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def ask(fields: dict, visit_kind: str = "antenatal") -> list[dict]:
    response = client.post("/api/danger", json={"fields": fields, "visit_kind": visit_kind})
    assert response.status_code == 200, response.text
    return response.json()["danger_alerts"]


class TestCorrectedValues:
    def test_a_corrected_blood_pressure_now_raises_the_rule(self) -> None:
        """The value as heard (115/70) does not match; the confirmed one (150/100) does."""
        heard = ask({"bp": {"sys": 115, "dia": 70}, "symptoms": ["headache"]})
        heard_ids = {alert["rule_id"] for alert in heard}
        assert "anc_high_bp" not in heard_ids
        assert "preg_high_bp_headache" not in heard_ids

        confirmed = ask({"bp": {"sys": 150, "dia": 100}, "symptoms": ["headache"]})
        ids = {alert["rule_id"] for alert in confirmed}
        assert "preg_high_bp_headache" in ids
        assert "anc_high_bp" in ids
        assert "bp" in confirmed[0]["matched_fields"]

    def test_a_corrected_symptom_now_raises_the_rule(self) -> None:
        without = ask({"bp": {"sys": 150, "dia": 100}, "symptoms": ["fever"]})
        without_ids = {alert["rule_id"] for alert in without}
        assert "preg_high_bp_headache" not in without_ids
        assert without_ids == {"anc_high_bp"}

        with_headache = ask({"bp": {"sys": 150, "dia": 100}, "symptoms": ["fever", "headache"]})
        ids = {alert["rule_id"] for alert in with_headache}
        assert "preg_high_bp_headache" in ids
        assert "anc_high_bp" in ids

    def test_a_correction_that_removes_the_bp_danger_leaves_only_the_symptom_rule(self) -> None:
        """Correcting the pressure down must drop the high-BP rule."""
        alerts = ask({"bp": {"sys": 120, "dia": 80}, "symptoms": ["headache"]})
        ids = {alert["rule_id"] for alert in alerts}
        assert "anc_high_bp" not in ids
        assert "preg_high_bp_headache" not in ids
        assert ids == {"anc_severe_headache"}

    def test_newborn_rule_uses_the_confirmed_symptoms(self) -> None:
        alerts = ask(
            {"baby_age_days": 5, "symptoms": ["not_feeding", "fever"]},
            visit_kind="newborn",
        )
        ids = {alert["rule_id"] for alert in alerts}
        assert "newborn_not_feeding_fever" in ids
        assert "hbnc_not_feeding" in ids


class TestShapes:
    def test_empty_fields_returns_no_alerts(self) -> None:
        assert ask({}) == []

    def test_rule_context_is_respected(self) -> None:
        fields = {"bp": {"sys": 150, "dia": 100}, "symptoms": ["headache"]}
        alerts = ask(fields, visit_kind="general")
        assert [alert["rule_id"] for alert in alerts] == ["general_high_bp"]

    def test_unknown_fields_do_not_crash(self) -> None:
        assert ask({"systolic": 999, "mood": "tired"}) == []

    def test_alerts_say_they_are_unreviewed(self) -> None:
        alerts = ask({"symptoms": ["bleeding"]})
        assert alerts[0]["reviewed_by_clinician"] is False
        assert alerts[0]["message_en"]
        assert alerts[0]["message_hinglish"]

    def test_supplied_contract_text_is_still_untouched(self) -> None:
        """Extensions may be appended, but the supplied text must stay byte-identical."""
        from pathlib import Path

        contract = Path(__file__).resolve().parents[2] / "docs" / "CONTRACT.md"
        context = Path(__file__).resolve().parents[2] / "docs" / "context" / "06_API_CONTRACT.md"
        if contract.is_file() and context.is_file():
            supplied = context.read_bytes()
            assert contract.read_bytes().startswith(supplied)
            remainder = contract.read_bytes()[len(supplied) :]
            assert not remainder or b"Extensions" in remainder
