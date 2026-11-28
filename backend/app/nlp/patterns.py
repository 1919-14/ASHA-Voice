"""Boundary fragments that behave correctly with Devanagari.

Why this exists: Python's `\\b` and `\\w` do not treat Devanagari vowel signs as word
characters. A sign such as the trailing "ी" in "बीपी" belongs to category Mn, so
`\\b` after it finds a boundary between two non-word characters and refuses to
match. Every `\\b`-terminated Devanagari pattern silently failed for this reason.

These lookarounds use an explicit character class that covers Latin letters,
digits and the whole Devanagari block instead.
"""

from __future__ import annotations

WORD_CHARS = r"a-z0-9\u0900-\u097f"

# Start of a word: not preceded by a letter or digit in either script.
START = rf"(?<![{WORD_CHARS}])"

# End of a word: not followed by a letter or digit in either script.
END = rf"(?![{WORD_CHARS}])"
