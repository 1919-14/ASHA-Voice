"""A phonetic canonical form for Hindi and Hinglish tokens.

Speech recognisers spell the same name several ways: `pachaas`, `pachas`,
`pacchas`; `Sunita`, `Sunitha`, `Suneeta`; `Rampur` and `रामपुर`. Comparing raw
strings misses all of those, and fuzzy string scores then invent matches that are
only shape-similar (`sangeeta` -> `Geeta`).

The key is deliberately lossy and documented rule by rule:

1. Devanagari is transliterated to Roman (`रामपुर` -> `ramapur`). The mapping is
   the common ITRANS-style one, not a scholarly transliteration.
2. Lowercase; strip diacritics.
3. Collapse doubled letters (`pacchas` -> `pacas`).
4. Vowel length is dropped: `aa` -> `a`, `ee`/`ii` -> `i`, `oo`/`uu` -> `u`.
5. `v` and `w` merge to `v`; `ph` merges to `f`.
6. Aspirated consonants collapse to their plain class: `kh` -> `k`, `gh` -> `g`,
   `chh` -> `c`, `jh` -> `j`, `th` -> `t`, `dh` -> `d`, `bh` -> `b`.
7. A trailing `h` is dropped, and a trailing schwa-like `a` is dropped, because
   Hindi does not pronounce it (`rampur`, not `rampura`).

These rules are a hypothesis about speech, so they ship with an ablation:
`docs/NLP_RESULTS.md` reports matching accuracy and false-match rate for fuzzy
matching alone, with the key, and with character n-gram Dice on top.
"""

from __future__ import annotations

import unicodedata

# Consonants first, so a vowel inside a conjunct is handled predictably. This is a
# practical map for matching, not a transliteration standard.
_DEVANAGARI = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu",
    "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
    "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
    "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n",
    "ः": "h", "्": "", "़": "",
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
}

_ASPIRATES = (
    ("chh", "c"),
    ("kh", "k"),
    ("gh", "g"),
    ("jh", "j"),
    ("th", "t"),
    ("dh", "d"),
    ("bh", "b"),
)


def transliterate(text: str) -> str:
    """Devanagari to Roman, character by character."""
    return "".join(_DEVANAGARI.get(character, character) for character in text)


def phonetic_key(token: str) -> str:
    """The canonical key compared by the matcher. Examples in the module docstring."""
    text = transliterate(token)
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(character for character in text if not unicodedata.combining(character))
    text = "".join(character for character in text if character.isalnum())

    for aspirate, plain in _ASPIRATES:
        text = text.replace(aspirate, plain)

    text = text.replace("w", "v").replace("ph", "f")
    # Long vowels and doubled letters are the same sound for this purpose.
    pairs = (("aa", "a"), ("ee", "i"), ("ii", "i"), ("oo", "u"), ("uu", "u"))
    for long_vowel, short_vowel in pairs:
        text = text.replace(long_vowel, short_vowel)

    collapsed: list[str] = []
    for character in text:
        if not collapsed or collapsed[-1] != character:
            collapsed.append(character)
    text = "".join(collapsed)

    if text.endswith("h"):
        text = text[:-1]
    if text.endswith("a"):
        text = text[:-1]
    return text


def bigrams(key: str) -> set[str]:
    if len(key) < 2:
        return {key} if key else set()
    return {key[index : index + 2] for index in range(len(key) - 1)}


def trigrams(key: str) -> set[str]:
    if len(key) < 3:
        return {key} if key else set()
    return {key[index : index + 3] for index in range(len(key) - 2)}


def dice(left: str, right: str) -> float:
    """Dice similarity over character bigrams and trigrams, on keys.

    Averaged over the two orders so a short key is not punished for having fewer
    n-grams. Returns 0.0 when either side is empty.
    """
    if not left or not right:
        return 0.0
    scores: list[float] = []
    for grams in (bigrams, trigrams):
        first, second = grams(left), grams(right)
        if not first or not second:
            continue
        scores.append(2 * len(first & second) / (len(first) + len(second)))
    return sum(scores) / len(scores) if scores else 0.0


_VOWELS = frozenset("aiueo")


def skeleton(key: str) -> str:
    """The consonant frame of a key.

    Devanagari transliteration cannot know where Hindi deletes a schwa, so
    `कविता` gives `kvitaa` while `Kavita` gives `kavita`. Their consonant frames
    agree (`kvt`), and comparing frames is a safer last resort than a fuzzy score
    that rewards fragments.
    """
    return "".join(character for character in key if character not in _VOWELS)
