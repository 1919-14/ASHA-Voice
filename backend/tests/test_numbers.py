"""Number parsing.

Covers Romanised Hindi, English words, ASCII and Devanagari digits, composites
("ek sau pachaas" = 150, "one fifty" = 150) and the four fractions people
actually use for weight and measurements.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.nlp.numbers import (
    devanagari_digits_to_ascii,
    extract_numbers,
    load_lexicon,
    render_number,
    replace_number_words,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "app" / "data"


def parsed(text: str) -> str:
    """Normalise a phrase and return the rewritten text."""
    return replace_number_words(text)[0]


class TestSeedCompleteness:
    def test_every_hindi_word_maps_to_its_own_value(self) -> None:
        """The seed file is the contract for Romanised Hindi; nothing may be dropped."""
        seed = json.loads((DATA_DIR / "hindi_numbers.json").read_text(encoding="utf-8"))
        lex = load_lexicon()
        for word, value in seed["ones_and_tens"].items():
            assert lex.word_value(word) == float(value), word

    def test_all_of_one_to_ninety_nine_are_reachable(self) -> None:
        seed = json.loads((DATA_DIR / "hindi_numbers.json").read_text(encoding="utf-8"))
        values = set(seed["ones_and_tens"].values())
        # 1..99 must be coverable by the lexicon entries.
        assert values == set(range(1, 100))


class TestRomanHindi:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("saat mahine", "7 mahine"),
            ("chhe mahine", "6 mahine"),
            ("das din ka", "10 din ka"),
            ("pachpan kilo", "55 kilo"),
            ("assi", "80"),
            ("bees", "20"),
        ],
    )
    def test_simple_words(self, text: str, expected: str) -> None:
        assert parsed(text) == expected

    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("ek sau pachaas", "150"),
            ("ek sau", "100"),
            ("do sau", "200"),
            ("ek sau bees", "120"),
            ("ek sau pachaas by ek sau", "150 by 100"),
        ],
    )
    def test_composites(self, text: str, expected: str) -> None:
        assert parsed(text) == expected

    def test_bare_sau_is_one_hundred(self) -> None:
        assert parsed("sau") == "100"


class TestFractions:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("dedh kilo", "1.5 kilo"),
            ("dhai", "2.5"),
            ("sava do", "2.25"),
            ("sadhe teen", "3.5"),
        ],
    )
    def test_fractions(self, text: str, expected: str) -> None:
        assert parsed(text) == expected


class TestEnglish:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("seven months", "7 months"),
            ("one fifty by one hundred", "150 by 100"),
            ("one hundred fifty", "150"),
            ("one hundred and fifty", "150"),
            ("ninety", "90"),
            ("twelve", "12"),
        ],
    )
    def test_english_words(self, text: str, expected: str) -> None:
        assert parsed(text) == expected


class TestDevanagari:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("१५०", "150"),
            ("७ महीने", "7 महीने"),
            ("एक सौ पचास", "150"),
            ("दस दिन", "10 दिन"),
        ],
    )
    def test_devanagari_digits_and_words(self, text: str, expected: str) -> None:
        assert parsed(text) == expected

    def test_digit_translation_is_exhaustive(self) -> None:
        assert devanagari_digits_to_ascii("०१२३४५६७८९") == "0123456789"


class TestEdgeCases:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("bp 150/100", "bp 150/100"),
            ("bp 150 / 100", "bp 150 / 100"),
            ("1.5 kilo", "1.5 kilo"),
            ("no numbers here", "no numbers here"),
        ],
    )
    def test_things_that_are_not_numbers(self, text: str, expected: str) -> None:
        assert parsed(text) == expected

    def test_changes_are_reported(self) -> None:
        text, changes = replace_number_words("ek sau pachaas")
        assert text == "150"
        assert changes == ["ek sau pachaas->150"]

    def test_render_drops_trailing_zero(self) -> None:
        assert render_number(150.0) == "150"
        assert render_number(1.5) == "1.5"

    def test_extract_numbers_in_order(self) -> None:
        assert extract_numbers("ek sau bees by assi") == [120.0, 80.0]
