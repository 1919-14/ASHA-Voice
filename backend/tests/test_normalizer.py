"""Normalisation: the one canonical form the extractor reads."""

from __future__ import annotations

import pytest

from app.nlp.normalizer import normalize


class TestSampleUtterances:
    """The three utterances from the Round 1 demo must normalise cleanly."""

    def test_sample_a(self) -> None:
        result = normalize(
            "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."
        )
        assert result.text == "sunita 7 mahine bp 150/100 headache hai gaon rampur"

    def test_sample_b(self) -> None:
        result = normalize(
            "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai."
        )
        assert result.text == "meena ka bachcha 10 din ka not_feeding fever hai"

    def test_sample_c(self) -> None:
        result = normalize(
            "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo."
        )
        assert result.text == "kavita 6 mahine bp 120/80 weight 55 kilo"


class TestCaseAndPunctuation:
    def test_lowercases(self) -> None:
        assert normalize("SUNITA").text == "sunita"

    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            ("Sunita,", "sunita"),
            ("Sunita.", "sunita"),
            ("Sunita?", "sunita"),
            ("Sunita;", "sunita"),
            ("Sunita:", "sunita"),
            ("Sunita!", "sunita"),
            ("Sunita \u0964", "sunita"),  # Devanagari danda
        ],
    )
    def test_strips_punctuation(self, raw: str, expected: str) -> None:
        assert normalize(raw).text == expected

    def test_collapses_whitespace(self) -> None:
        assert normalize("  sunita    mahine  ").text == "sunita mahine"


class TestBloodPressureSeparators:
    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            ("bp 150 by 100", "bp 150/100"),
            ("bp 150 over 100", "bp 150/100"),
            ("bp 150 upar 100", "bp 150/100"),
            ("bp 150 slash 100", "bp 150/100"),
            ("bp 150 ke upar 100", "bp 150/100"),
            ("bp 150/100", "bp 150/100"),
        ],
    )
    def test_separators_unify(self, raw: str, expected: str) -> None:
        assert normalize(raw).text == expected

    def test_words_and_separator_together(self) -> None:
        assert normalize("bp ek sau pachaas by ek sau").text == "bp 150/100"

    def test_a_date_is_not_a_blood_pressure(self) -> None:
        # 20/12/2026 used to become "20/12 2026", so the next-visit date also
        # produced a BP of 20 over 12.
        assert normalize("agli visit 20/12/2026").text == "agli visit 20/12/2026"
        assert normalize("aaj 20/12/2026 ko bp 120 by 80").text == (
            "aaj 20/12/2026 ko bp 120/80"
        )


class TestSymptoms:
    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            ("sar dard hai", "headache hai"),
            ("sir dard hai", "headache hai"),
            ("bukhar hai", "fever hai"),
            ("doodh nahi pee raha", "not_feeding"),
            ("khoon aa raha hai", "bleeding hai"),
            ("ulti ho rahi hai", "vomiting hai"),
            ("saans tez hai", "fast_breathing hai"),
        ],
    )
    def test_symptom_variants_unify(self, raw: str, expected: str) -> None:
        assert normalize(raw).text == expected

    def test_longer_phrase_wins_over_shorter(self) -> None:
        """'doodh nahi pee raha' must not be split by a shorter synonym."""
        assert "not_feeding" in normalize("doodh nahi pee raha").text


class TestDevanagari:
    def test_mixed_devanagari_transcript(self) -> None:
        result = normalize("सुनीता, सात महीने, बीपी एक सौ पचास बाय एक सौ, सर दर्द है")
        assert "7" in result.text
        assert "150/100" in result.text
        assert "headache" in result.text


class TestChangeLog:
    def test_records_number_changes(self) -> None:
        assert "ek sau pachaas->150" in normalize("ek sau pachaas").changes

    def test_records_symptom_changes(self) -> None:
        assert "sar dard->headache" in normalize("sar dard").changes

    def test_no_changes_for_plain_text(self) -> None:
        assert normalize("sunita").changes == ()

    def test_keeps_the_raw_text(self) -> None:
        raw = "Sunita, saat mahine"
        assert normalize(raw).raw == raw
