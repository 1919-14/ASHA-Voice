"""Answer classification: confirm, reject, correct, unclear."""

from __future__ import annotations

from datetime import date

import pytest

from app.engine.answer import classify

TODAY = date(2026, 11, 28)
BP = {"sys": 150, "dia": 100}


class TestConfirm:
    @pytest.mark.parametrize(
        "utterance",
        ["haan", "haan sahi hai", "sahi", "theek hai", "ji", "yes", "correct", "हाँ", "हां"],
    )
    def test_confirm_words(self, utterance: str) -> None:
        result = classify("bp", BP, utterance, TODAY)
        assert result.intent == "confirm"
        assert result.value is None
        assert result.display is None

    def test_repeating_the_current_value_confirms_it(self) -> None:
        result = classify("bp", BP, "ek sau pachaas by ek sau", TODAY)
        assert result.intent == "confirm"


class TestReject:
    @pytest.mark.parametrize("utterance", ["nahi", "nahin", "galat", "no", "wrong", "नहीं"])
    def test_reject_words_without_a_value(self, utterance: str) -> None:
        result = classify("bp", BP, utterance, TODAY)
        assert result.intent == "reject"
        assert result.value is None


class TestCorrect:
    def test_bp_correction_with_a_reject_word(self) -> None:
        result = classify("bp", BP, "nahi ek sau bees by assi", TODAY)
        assert result.intent == "correct"
        assert result.value == {"sys": 120, "dia": 80}
        assert result.display == "120/80"

    def test_bp_correction_without_a_reject_word(self) -> None:
        result = classify("bp", BP, "120/80", TODAY)
        assert result.intent == "correct"
        assert result.value == {"sys": 120, "dia": 80}

    def test_weight_correction(self) -> None:
        result = classify("weight_kg", 60.0, "pachpan", TODAY)
        assert result.intent == "correct"
        assert result.value == 55.0

    def test_correcting_to_the_same_value_is_a_confirmation(self) -> None:
        assert classify("weight_kg", 55.0, "pachpan", TODAY).intent == "confirm"

    def test_months_correction(self) -> None:
        result = classify("pregnancy_months", 7, "chhe mahine", TODAY)
        assert result.intent == "correct"
        assert result.value == 6
        assert result.display == "6"

    def test_baby_age_correction(self) -> None:
        result = classify("baby_age_days", 10, "barah din", TODAY)
        assert result.intent == "correct"
        assert result.value == 12

    def test_name_correction(self) -> None:
        result = classify("name", "Sunita", "nahi Meena", TODAY)
        assert result.intent == "correct"
        assert result.value == "Meena"

    def test_village_correction(self) -> None:
        result = classify("village", "Rampur", "gaon Shivpur", TODAY)
        assert result.intent == "correct"
        assert result.value == "Shivpur"

    def test_next_visit_correction(self) -> None:
        result = classify("next_visit", "2026-12-01", "kal", TODAY)
        assert result.intent == "correct"
        assert result.value == "2026-11-29"

    def test_symptom_correction(self) -> None:
        """Order follows the lexicon, not the spoken order; both codes must appear."""
        result = classify("symptoms", ["fever"], "fever aur headache", TODAY)
        assert result.intent == "correct"
        assert sorted(result.value) == ["fever", "headache"]


class TestImplausibleCorrections:
    @pytest.mark.parametrize(
        ("utterance", "current"),
        [
            ("bp 500 by 600", BP),
            ("bp 80 by 300", BP),
            ("50 mahine", 7),
            ("900 kilo", 55.0),
        ],
    )
    def test_impossible_value_is_not_accepted(self, utterance: str, current: object) -> None:
        """Never write an impossible value into the record as green."""
        result = classify(
            "bp" if "bp" in utterance else "pregnancy_months", current, utterance, TODAY
        )
        assert result.intent == "unclear"
        assert result.value is None


class TestUnclear:
    @pytest.mark.parametrize("utterance", ["umm", "kya", "aap boliye", "samajh nahi aaya"])
    def test_unclear_words(self, utterance: str) -> None:
        result = classify("bp", BP, utterance, TODAY)
        assert result.intent == "unclear"

    def test_empty_utterance_is_unclear(self) -> None:
        assert classify("bp", BP, "   ", TODAY).intent == "unclear"


class TestFieldCoverage:
    @pytest.mark.parametrize(
        ("field_name", "current", "utterance"),
        [
            ("visit_type", "anc", "teeka"),
            ("symptoms", ["fever"], "khoon"),
        ],
    )
    def test_other_fields(self, field_name: str, current: object, utterance: str) -> None:
        result = classify(field_name, current, utterance, TODAY)
        assert result.intent in ("correct", "unclear")
