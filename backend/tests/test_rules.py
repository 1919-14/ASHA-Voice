"""Plausibility ranges and danger rules."""

from __future__ import annotations

from datetime import date

import pytest

from app.engine import rules

TODAY = date(2026, 11, 28)


class TestPlausibility:
    @pytest.mark.parametrize(
        ("systolic", "diastolic", "expected"),
        [
            (150, 100, True),
            (120, 80, True),
            (70, 40, True),
            (250, 150, True),
            (69, 40, False),
            (251, 100, False),
            (120, 39, False),
            (120, 151, False),
            (80, 120, False),  # systolic must exceed diastolic
            (120, 120, False),
        ],
    )
    def test_bp(self, systolic: int, diastolic: int, expected: bool) -> None:
        assert rules.is_plausible("bp", {"sys": systolic, "dia": diastolic}, TODAY) is expected

    def test_bp_with_missing_parts_is_implausible(self) -> None:
        assert rules.is_plausible("bp", {"sys": 120}, TODAY) is False
        assert rules.is_plausible("bp", "120/80", TODAY) is False

    @pytest.mark.parametrize(
        ("value", "expected"),
        [(1, True), (55, True), (150, True), (0, False), (151, False)],
    )
    def test_weight(self, value: float, expected: bool) -> None:
        assert rules.is_plausible("weight_kg", value, TODAY) is expected

    @pytest.mark.parametrize(
        ("field_name", "value", "expected"),
        [
            ("pregnancy_months", 1, True),
            ("pregnancy_months", 10, True),
            ("pregnancy_months", 0, False),
            ("pregnancy_months", 11, False),
            ("pregnancy_weeks", 4, True),
            ("pregnancy_weeks", 42, True),
            ("pregnancy_weeks", 3, False),
            ("pregnancy_weeks", 43, False),
            ("baby_age_days", 0, True),
            ("baby_age_days", 365, True),
            ("baby_age_days", 366, False),
        ],
    )
    def test_pregnancy_and_baby_age(
        self, field_name: str, value: int, expected: bool
    ) -> None:
        assert rules.is_plausible(field_name, value, TODAY) is expected

    def test_next_visit_today_is_acceptable(self) -> None:
        assert rules.is_plausible("next_visit", "2026-11-28", TODAY) is True

    def test_next_visit_in_the_future_is_acceptable(self) -> None:
        assert rules.is_plausible("next_visit", "2026-12-05", TODAY) is True

    def test_next_visit_in_the_past_is_rejected(self) -> None:
        assert rules.is_plausible("next_visit", "2026-11-27", TODAY) is False

    def test_next_visit_must_be_a_date(self) -> None:
        assert rules.is_plausible("next_visit", "agle hafte", TODAY) is False

    def test_unknown_field_is_accepted(self) -> None:
        assert rules.is_plausible("name", "Sunita", TODAY) is True


class TestDangerRules:
    def test_sample_a_fires_high_bp_with_headache(self) -> None:
        alerts = rules.evaluate_danger(
            {"bp": {"sys": 150, "dia": 100}, "symptoms": ["headache"]}, "antenatal"
        )
        ids = {alert.rule_id for alert in alerts}
        assert "preg_high_bp_headache" in ids
        assert "anc_high_bp" in ids
        combined = next(
            alert for alert in alerts if alert.rule_id == "preg_high_bp_headache"
        )
        assert combined.matched_fields == ("bp", "symptoms")
        assert combined.reviewed_by_clinician is False

    def test_sample_b_fires_not_feeding_with_fever(self) -> None:
        alerts = rules.evaluate_danger(
            {"baby_age_days": 10, "symptoms": ["not_feeding", "fever"]}, "newborn"
        )
        ids = {alert.rule_id for alert in alerts}
        assert "newborn_not_feeding_fever" in ids
        assert "hbnc_not_feeding" in ids

    def test_sample_c_fires_nothing(self) -> None:
        alerts = rules.evaluate_danger(
            {"bp": {"sys": 120, "dia": 80}, "weight_kg": 55.0}, "antenatal"
        )
        assert alerts == []

    def test_high_bp_alone_is_not_the_combined_rule_but_is_still_an_alert(self) -> None:
        alerts = rules.evaluate_danger({"bp": {"sys": 150, "dia": 100}}, "antenatal")
        ids = {alert.rule_id for alert in alerts}
        assert "preg_high_bp_headache" not in ids
        assert "anc_high_bp" in ids

    def test_normal_bp_with_headache_is_not_the_combined_rule(self) -> None:
        alerts = rules.evaluate_danger(
            {"bp": {"sys": 120, "dia": 80}, "symptoms": ["headache"]}, "antenatal"
        )
        ids = {alert.rule_id for alert in alerts}
        assert "preg_high_bp_headache" not in ids
        assert ids == {"anc_severe_headache"}

    def test_diastolic_threshold_alone_is_enough(self) -> None:
        alerts = rules.evaluate_danger(
            {"bp": {"sys": 130, "dia": 90}, "symptoms": ["headache"]}, "antenatal"
        )
        assert "preg_high_bp_headache" in {alert.rule_id for alert in alerts}

    def test_bleeding_fires_only_in_antenatal_context(self) -> None:
        fields = {"symptoms": ["bleeding"]}
        assert [a.rule_id for a in rules.evaluate_danger(fields, "antenatal")] == [
            "preg_bleeding"
        ]
        assert rules.evaluate_danger(fields, "newborn") == []

    def test_fast_breathing_fires_only_in_newborn_context(self) -> None:
        fields = {"symptoms": ["fast_breathing"]}
        assert [a.rule_id for a in rules.evaluate_danger(fields, "newborn")] == [
            "newborn_fast_breathing"
        ]
        assert rules.evaluate_danger(fields, "antenatal") == []

    def test_alerts_carry_the_contract_wording(self) -> None:
        alert = rules.evaluate_danger({"symptoms": ["bleeding"]}, "antenatal")[0]
        assert alert.message_hinglish.startswith("Khatre ka sanket ho sakta hai.")
        assert alert.message_en.startswith("Possible danger sign.")
        assert "referral" in alert.message_en

    def test_every_shipped_rule_is_flagged_unreviewed(self) -> None:
        """Clinical safety: no rule may ship as clinician-approved."""
        assert rules.danger_rules_reviewed() is False
        for rule in rules.danger_rules():
            assert rule["id"]

    def test_unknown_test_name_fails_loudly(self, monkeypatch) -> None:
        """A typo in the JSON must not silently disable a rule."""
        broken = (
            {
                "id": "broken",
                "context": "antenatal",
                "all": [{"field": "bp", "test": "not_a_real_test"}],
                "message_hinglish": "x",
                "message_en": "x",
            },
        )
        monkeypatch.setattr(rules, "danger_rules", lambda: broken)
        with pytest.raises(KeyError):
            rules.evaluate_danger({"bp": {"sys": 150, "dia": 100}}, "antenatal")
