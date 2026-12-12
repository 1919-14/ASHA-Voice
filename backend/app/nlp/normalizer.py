"""Text normalisation.

The goal is one canonical form for the extractor: lowercase, no punctuation,
numbers as digits, symptoms as canonical codes, and one blood-pressure separator.

Every change is recorded. That list becomes the field `reasons` later, so the UI
can say "150 came from the words 'ek sau pachaas'" instead of pretending the
number was heard directly.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.nlp import lexicon
from app.nlp.numbers import devanagari_digits_to_ascii, replace_number_words

# Punctuation that carries no meaning here. "Danda" is the Devanagari full stop.
PUNCTUATION_RE = re.compile(r"[,!?;:\u0964\"'()\[\]{}]")
SPACE_RE = re.compile(r"\s+")

# A blood pressure spoken as "150 by 100", "150 bai 100", "150 ke upar 100",
# "150 x 100" or "150-100". Both numbers are digits by the time this runs, so
# the separator only has to be recognised, not parsed. Chrome's Hindi recogniser
# returns several spellings of "by" and mixes them with English ones.
# The leading lookbehind and trailing lookahead keep a date out of this: in
# "20/12/2026" the first slash has a slash after its two numbers, and starting the
# match at "12" is blocked because "12" follows a digit or slash. Without them the
# next-visit date also read as a blood pressure of 20 over 12.
BP_SEPARATOR_RE = re.compile(
    r"(?<![\d/])(\d+(?:\.\d+)?)\s*(?:ke\s+upar|ke\s+oopar|upar|oopar|by|bai|bay|baai|"
    r"over|slash|बाय|बाई|बाइ|के\s+ऊपर|के\s+उपर|/|-|x)\s*(\d+(?:\.\d+)?)(?!/\d)"
)


@dataclass(frozen=True)
class NormalizedText:
    """Result of normalising one transcript."""

    text: str
    changes: tuple[str, ...]
    raw: str


def normalize(raw: str) -> NormalizedText:
    """Normalise a transcript and record what changed."""
    changes: list[str] = []

    text = raw.strip().lower()

    # Devanagari digits first, so the punctuation and number passes see ASCII.
    text = devanagari_digits_to_ascii(text)
    text = PUNCTUATION_RE.sub(" ", text)
    text = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", text)
    text = SPACE_RE.sub(" ", text).strip()

    # Symptoms before numbers: "doodh nahi pee raha" must not be read as a number
    # phrase, and canonical codes are never numbers.
    text, symptom_changes = lexicon.replace_symptom_phrases(text)
    changes.extend(symptom_changes)

    text, number_changes = replace_number_words(text)
    changes.extend(number_changes)

    text, separator_count = BP_SEPARATOR_RE.subn(r"\1/\2", text)
    if separator_count:
        changes.append(f"bp_separator->/ x{separator_count}")

    text = SPACE_RE.sub(" ", text).strip()
    return NormalizedText(text=text, changes=tuple(changes), raw=raw)
