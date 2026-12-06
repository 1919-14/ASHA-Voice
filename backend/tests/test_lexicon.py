"""Lexicon lookups: fuzzy matching, symptom codes and visit-kind inference."""

from __future__ import annotations

import pytest

from app.nlp import lexicon


class TestSeedContent:
    def test_names_and_villages_are_loaded(self) -> None:
        assert "Sunita" in lexicon.names()
        assert "Rampur" in lexicon.villages()

    def test_symptom_codes_are_loaded(self) -> None:
        codes = lexicon.canonical_symptoms()
        assert "headache" in codes
        assert "not_feeding" in codes
        # Underscore keys are notes, not symptoms.
        assert not any(code.startswith("_") for code in codes)

    def test_every_seed_synonym_maps_to_its_code(self) -> None:
        phrases = lexicon.symptom_phrases()
        assert phrases["sar dard"] == "headache"
        assert phrases["doodh nahi pee raha"] == "not_feeding"
        assert phrases["khoon"] == "bleeding"


class TestFuzzyMatching:
    @pytest.mark.parametrize(
        ("query", "expected"),
        [
            ("Sunita", "Sunita"),
            ("sunitha", "Sunita"),
            ("Sunitta", "Sunita"),
            ("SUNITHA", "Sunita"),
            ("Rampur", "Rampur"),
            ("Shivpoor", "Shivpur"),
        ],
    )
    def test_close_spellings_match(self, query: str, expected: str) -> None:
        choices = lexicon.names() if expected == "Sunita" else lexicon.villages()
        result = lexicon.best_fuzzy(query, choices)
        assert result is not None
        match, score = result
        assert match == expected
        assert 0.8 <= score <= 1.0

    @pytest.mark.parametrize("query", ["Rampoor", "suneeta", "mina"])
    def test_measured_misses_below_threshold_are_rejected(self, query: str) -> None:
        """0.8 is the spec's acceptance bar and is not lowered to look better.

        Measured WRatio: Rampoor/Rampur 76.9, suneeta/sunita 76.9, mina/meena 66.7.
        These become low-confidence loose matches downstream, so the field is read
        back and the worker corrects it. That is the product behaving correctly,
        not a matching failure to paper over.
        """
        choices = lexicon.names() if query in ("suneeta", "mina") else lexicon.villages()
        # The rapidfuzz tier alone still rejects them, which is the recorded bar.
        assert lexicon.best_fuzzy(query, choices, mode="fuzzy") is None

    def test_exact_match_scores_one(self) -> None:
        result = lexicon.best_fuzzy("Sunita", lexicon.names())
        assert result is not None
        assert result[1] == pytest.approx(1.0)

    def test_unrelated_word_is_rejected(self) -> None:
        """Below the 0.8 threshold we refuse rather than guess."""
        assert lexicon.best_fuzzy("Zzzq", lexicon.names()) is None

    def test_empty_query_is_rejected(self) -> None:
        assert lexicon.best_fuzzy("", lexicon.names()) is None


class TestVisitKind:
    def test_newborn_from_bachcha_and_din_ka(self) -> None:
        assert lexicon.detect_visit_kind("meena ka bachcha 10 din ka") == "newborn"

    def test_antenatal_from_mahine(self) -> None:
        assert lexicon.detect_visit_kind("sunita 7 mahine") == "antenatal"

    def test_immunisation_from_teeka(self) -> None:
        assert lexicon.detect_visit_kind("aaj teeka lagaya") == "immunisation"

    def test_newborn_wins_when_both_appear(self) -> None:
        """A sick newborn note may mention the mother's months; the baby matters more."""
        assert lexicon.detect_visit_kind("bachcha 10 din ka, maa 7 mahine") == "newborn"

    def test_general_when_nothing_matches(self) -> None:
        assert lexicon.detect_visit_kind("routine check") == "general"


class TestPhoneticTier:
    """NLP-1: the key and n-gram tiers recover what rapidfuzz misses.

    The ablation with accuracy and false-match rate is in docs/NLP_RESULTS.md.
    """

    @pytest.mark.parametrize(
        ("query", "choices", "expected"),
        [
            ("Rampoor", lexicon.villages(), "Rampur"),
            ("suneeta", lexicon.names(), "Sunita"),
            ("mina", lexicon.names(), "Meena"),
            ("रामपुर", lexicon.villages(), "Rampur"),
        ],
    )
    def test_recovers_a_spelling_variant(
        self, query: str, choices: tuple[str, ...], expected: str
    ) -> None:
        found = lexicon.best_fuzzy(query, choices)
        assert found is not None
        assert found[0] == expected
