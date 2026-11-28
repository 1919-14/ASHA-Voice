"""Number parsing for spoken visit notes.

Chrome's Hindi recognition mixes four kinds of number in one transcript: ASCII
digits ("150"), Romanised Hindi words ("ek sau pachaas"), English words
("one fifty") and Devanagari words or digits ("एक सौ पचास", "१५०"). This module
converts all of them to plain digits so the extractor sees one form.

Fractions matter because "dedh kilo" and "sadhe saath" are how people actually
speak about weight and blood pressure in this context.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

ENGLISH_UNITS = {
    "zero": 0,
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
}

ENGLISH_TEENS = {
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "thirteen": 13,
    "fourteen": 14,
    "fifteen": 15,
    "sixteen": 16,
    "seventeen": 17,
    "eighteen": 18,
    "nineteen": 19,
}

ENGLISH_TENS = {
    "twenty": 20,
    "thirty": 30,
    "forty": 40,
    "fifty": 50,
    "sixty": 60,
    "seventy": 70,
    "eighty": 80,
    "ninety": 90,
}

HUNDRED_WORDS = {"hundred", "sau", "सौ"}
JOINERS = {"and", "aur", "और"}
DIGIT_RE = re.compile(r"^\d+(?:\.\d+)?$")
DIGITS_ONLY_RE = re.compile(r"\d+(?:\.\d+)?")


@dataclass(frozen=True)
class NumberLexicon:
    """Everything the parser needs, loaded once from JSON."""

    words: dict[str, float]
    fractions: dict[str, float]
    multipliers: dict[str, float]
    devanagari_digits: dict[str, str]

    def word_value(self, token: str) -> float | None:
        return self.words.get(token)


def _load_json(name: str) -> object:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def load_lexicon() -> NumberLexicon:
    """Build the lexicon from the data files. Cached: the files ship with the image."""
    roman: dict[str, float] = dict(_load_json("hindi_numbers.json")["ones_and_tens"])
    multipliers = {
        str(k): float(v) for k, v in _load_json("hindi_numbers.json")["multipliers"].items()
    }
    fractions = {
        str(k): float(v) for k, v in _load_json("hindi_numbers.json")["fractions"].items()
    }

    devanagari = _load_json("devanagari.json")
    devanagari_numbers = {
        str(k): float(v) for k, v in devanagari["numbers"].items()  # type: ignore[index]
    }

    words: dict[str, float] = {}
    for source in (ENGLISH_UNITS, ENGLISH_TEENS, ENGLISH_TENS):
        words.update({k: float(v) for k, v in source.items()})
    words.update(roman)
    words.update(devanagari_numbers)

    return NumberLexicon(
        words=words,
        fractions=fractions,
        multipliers=multipliers,
        devanagari_digits={
            str(k): str(v)
            for k, v in devanagari["digits"].items()  # type: ignore[index]
        },
    )


def devanagari_digits_to_ascii(text: str) -> str:
    """Convert Devanagari digit characters (U+0966 to U+096F) to ASCII digits."""
    lex = load_lexicon()
    return text.translate(str.maketrans(lex.devanagari_digits))


def render_number(value: float) -> str:
    """Render a parsed value without a trailing '.0'."""
    if float(value).is_integer():
        return str(int(value))
    return f"{value:g}"


def _scalar(token: str, lex: NumberLexicon) -> float | None:
    """A plain numeric token: ASCII digits or a single number word."""
    if DIGIT_RE.match(token):
        return float(token)
    return lex.word_value(token)


def _parse_at(
    tokens: list[str], index: int, lex: NumberLexicon
) -> tuple[float, int] | None:
    """Try to parse a number phrase starting at `index`.

    Returns the value and how many tokens it consumed, or None if this position
    does not start a number.
    """
    token = tokens[index]

    # A blood-pressure token like "150/100" is the extractor's business, not ours.
    if "/" in token:
        return None

    # "dedh" = 1.5, "dhai" = 2.5
    if token in lex.fractions and lex.fractions[token] in (1.5, 2.5):
        return lex.fractions[token], 1

    # "sava X" = X + 0.25, "sadhe X" = X + 0.5
    if token in lex.fractions:
        base = _scalar(tokens[index + 1], lex) if index + 1 < len(tokens) else None
        if base is None:
            return None
        return base + lex.fractions[token], 2

    # A bare multiplier: "sau" on its own means 100.
    if token in HUNDRED_WORDS:
        return 100.0, 1

    value = _scalar(token, lex)
    if value is None:
        return None

    next_index = index + 1

    # "ek sau pachaas" = 150, "do sau" = 200, "one hundred and fifty" = 150
    if next_index < len(tokens) and tokens[next_index] in HUNDRED_WORDS:
        total = value * 100.0
        consumed = 2
        tail_index = next_index + 1
        if tail_index < len(tokens) and tokens[tail_index] in JOINERS:
            tail_index += 1
            consumed += 1
        tail = _scalar(tokens[tail_index], lex) if tail_index < len(tokens) else None
        if tail is not None and tail < 100:
            total += tail
            consumed += 1
        return total, consumed

    # "one fifty" = 150: an English unit followed by an English tens word.
    if (
        next_index < len(tokens)
        and token in ENGLISH_UNITS
        and tokens[next_index] in ENGLISH_TENS
    ):
        return value * 100.0 + ENGLISH_TENS[tokens[next_index]], 2

    return value, 1


def replace_number_words(text: str) -> tuple[str, list[str]]:
    """Replace every number phrase with digits.

    Returns the rewritten text and a list of human-readable changes, which the
    normaliser exposes as reasons.
    """
    lex = load_lexicon()
    # Devanagari digits are handled here rather than by every caller, so a
    # transcript mixing Devanagari digits with Roman words needs no special case.
    tokens = devanagari_digits_to_ascii(text).split()
    out: list[str] = []
    changes: list[str] = []
    index = 0

    while index < len(tokens):
        parsed = _parse_at(tokens, index, lex)
        if parsed is None:
            out.append(tokens[index])
            index += 1
            continue
        value, consumed = parsed
        rendered = render_number(value)
        original = " ".join(tokens[index : index + consumed])
        if original != rendered:
            changes.append(f"{original}->{rendered}")
        out.append(rendered)
        index += consumed

    return " ".join(out), changes


def extract_numbers(text: str) -> list[float]:
    """All numbers in a phrase, in order. Used by the answer classifier."""
    normalised, _ = replace_number_words(devanagari_digits_to_ascii(text.lower()))
    return [float(match) for match in DIGITS_ONLY_RE.findall(normalised)]
