"""Confidence scoring.

The arithmetic is pinned exactly, because a silent change to a weight would
change which fields get read back, which is the product.
"""

from __future__ import annotations

from datetime import date

import pytest

from app.engine import config
from app.engine.confidence import (
    agreement_score,
    display_value,
    green_threshold,
    score_candidate,
    status_for,
)
from app.nlp.extractor import FieldCandidate, extract

TODAY = date(2026, 11, 28)
SAMPLE_A = "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."


def candidate(name: str, value: object, match_type: str = "strict", score: float = 1.0):
    return FieldCandidate(
        name=name, value=value, span=(0, 1), match_type=match_type, match_score=score
    )


class TestArithmetic:
    def test_strict_non_numeric_is_the_base_score(self) -> None:
        """0.35*0.8 + 0.25*1 + 0.20*1 + 0.20*1 = 0.93"""
        scored = score_candidate(candidate("name", "Sunita"), today=TODAY)
        assert scored.confidence == pytest.approx(0.93)
        assert scored.status == "green"

    def test_risk_bearing_numeral_takes_the_penalty(self) -> None:
        """0.93 * 0.9 = 0.837 -> amber, which is why BP is read back."""
        scored = score_candidate(
            candidate("bp", {"sys": 150, "dia": 100}), today=TODAY
        )
        assert scored.confidence == pytest.approx(0.837)
        assert scored.status == "amber"
        assert "numeral_penalty" in scored.reasons

    def test_pregnancy_months_is_not_penalised(self) -> None:
        """Q-001: months stays green so sample (a) reads back only blood pressure."""
        scored = score_candidate(candidate("pregnancy_months", 7), today=TODAY)
        assert scored.confidence == pytest.approx(0.93)
        assert scored.status == "green"
        assert "numeral_penalty" not in scored.reasons

    def test_loose_match_scores_lower(self) -> None:
        """0.35*0.8 + 0.25*0.6 + 0.20 + 0.20 = 0.83 (symptoms carry no penalty)"""
        scored = score_candidate(
            candidate("symptoms", ["fever"], match_type="loose"), today=TODAY
        )
        assert scored.confidence == pytest.approx(0.83)
        assert "loose_match" in scored.reasons

    def test_fuzzy_lexicon_score_feeds_the_score(self) -> None:
        """0.35*0.8 + 0.25 + 0.20 + 0.20*0.9 = 0.91"""
        scored = score_candidate(candidate("name", "Sunita", score=0.9), today=TODAY)
        assert scored.confidence == pytest.approx(0.91)
        assert "fuzzy_match" in scored.reasons

    def test_unmatched_village_scores_at_the_floor(self) -> None:
        """A loose village with no lexicon match: 0.28 + 0.15 + 0.20 + 0 = 0.63 -> amber."""
        scored = score_candidate(
            candidate("village", "Zzzqpur", match_type="loose", score=0.0), today=TODAY
        )
        assert scored.confidence == pytest.approx(0.63)
        assert scored.status == "amber"

    def test_low_asr_confidence_lowers_the_score(self) -> None:
        """0.35*0.6 + 0.25 + 0.20 + 0.20 = 0.86"""
        scored = score_candidate(
            candidate("name", "Sunita"), asr_confidence=0.6, today=TODAY
        )
        assert scored.confidence == pytest.approx(0.86)
        assert "low_asr_confidence" in scored.reasons

    def test_score_is_clamped(self) -> None:
        scored = score_candidate(candidate("name", "Sunita"), asr_confidence=9.0, today=TODAY)
        assert scored.confidence <= 1.0


class TestValidity:
    def test_invalid_value_is_always_red_with_zero_confidence(self) -> None:
        scored = score_candidate(
            candidate("bp", {"sys": 10, "dia": 300}),
            today=TODAY,
            is_valid=lambda _name, _value: False,
        )
        assert scored.status == "red"
        assert scored.confidence == 0.0
        assert "invalid_value" in scored.reasons

    def test_valid_value_is_unaffected(self) -> None:
        scored = score_candidate(
            candidate("bp", {"sys": 120, "dia": 80}),
            today=TODAY,
            is_valid=lambda _name, _value: True,
        )
        assert scored.status == "amber"


class TestThresholds:
    def test_default_green_threshold(self) -> None:
        assert green_threshold("name", "low") == 0.85

    def test_noise_raises_the_green_threshold(self) -> None:
        assert green_threshold("name", "high") == 0.92

    @pytest.mark.parametrize("field_name", ["bp", "next_visit"])
    def test_bp_and_dates_never_go_green_low(self, field_name: str) -> None:
        """The floor survives any later threshold tuning."""
        assert green_threshold(field_name, "low") >= 0.85
        assert green_threshold(field_name, "high") >= 0.92

    def test_status_bands(self) -> None:
        assert status_for(0.85, "name", "low") == "green"
        assert status_for(0.84, "name", "low") == "amber"
        assert status_for(0.60, "name", "low") == "amber"
        assert status_for(0.59, "name", "low") == "red"

    def test_noise_turns_a_borderline_green_into_amber(self) -> None:
        """0.86 clears 0.85 but not 0.92. This is how noisy mode adds read-backs."""
        assert status_for(0.86, "name", "low") == "green"
        assert status_for(0.86, "name", "high") == "amber"


class TestAgreement:
    def test_no_alternatives_reports_the_single_alternative_reason(self) -> None:
        score, reasons = agreement_score(candidate("bp", {"sys": 150, "dia": 100}), [], TODAY)
        assert score == 1.0
        assert reasons == ("single_asr_alternative",)

    def test_all_alternatives_agree(self) -> None:
        score, reasons = agreement_score(
            candidate("bp", {"sys": 150, "dia": 100}),
            ["BP 150/100", "bp ek sau pachaas by ek sau"],
            TODAY,
        )
        assert score == 1.0
        assert reasons == ()

    def test_half_the_alternatives_agree(self) -> None:
        score, reasons = agreement_score(
            candidate("bp", {"sys": 150, "dia": 100}),
            ["bp 150/100", "bp 120/80"],
            TODAY,
        )
        assert score == pytest.approx(0.5)
        assert reasons == ("alternatives_disagree",)

    def test_alternative_missing_the_field_counts_as_disagreement(self) -> None:
        score, _ = agreement_score(
            candidate("bp", {"sys": 150, "dia": 100}), ["kuch samajh nahi aaya"], TODAY
        )
        assert score == 0.0


class TestEndToEndOnSampleA:
    def test_only_blood_pressure_is_read_back(self) -> None:
        """The Round 1 claim, checked against the real extractor and scorer."""
        extraction = extract(SAMPLE_A, TODAY)
        scored = {
            name: score_candidate(cand, today=TODAY)
            for name, cand in extraction.candidates.items()
        }

        readback = sorted(name for name, field in scored.items() if field.needs_readback)
        assert readback == ["bp"]
        assert scored["bp"].status == "amber"
        assert scored["pregnancy_months"].status == "green"
        assert scored["name"].status == "green"


class TestDisplay:
    @pytest.mark.parametrize(
        ("name", "value", "expected"),
        [
            ("bp", {"sys": 150, "dia": 100}, "150/100"),
            ("weight_kg", 55.0, "55"),
            ("pregnancy_months", 7, "7"),
            ("symptoms", ["fever", "headache"], "fever, headache"),
            ("name", "Sunita", "Sunita"),
            ("next_visit", "2026-12-01", "2026-12-01"),
        ],
    )
    def test_display_value(self, name: str, value: object, expected: str) -> None:
        assert display_value(name, value) == expected


class TestConfigIntegrity:
    def test_weights_sum_to_one(self) -> None:
        total = (
            config.WEIGHTS.asr
            + config.WEIGHTS.match
            + config.WEIGHTS.agreement
            + config.WEIGHTS.lexicon
        )
        assert total == pytest.approx(1.0)

    def test_amber_sits_below_green(self) -> None:
        assert config.AMBER_THRESHOLD < config.GREEN_THRESHOLD
