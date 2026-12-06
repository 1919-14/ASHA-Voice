"""Local lexicons: symptoms, names, villages, visit kinds.

Everything here is a data file shipped with the image. No lookup leaves the
process, which is what makes the tests network-free and the results repeatable.

Fuzzy matching exists because speech recognition mangles proper nouns: "Sunitha"
for Sunita, "Rampoor" for Rampur. A match below the threshold is rejected rather
than guessed, and the caller sees the score so the confidence layer can use it.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

from rapidfuzz import fuzz, process

from app.nlp.patterns import END, START
from app.nlp.phonetic import dice, phonetic_key, skeleton

MatchMode = Literal["fuzzy", "phonetic", "ngram"]

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# 0.8 as required by the engine spec, expressed on rapidfuzz's 0-100 scale.
FUZZY_THRESHOLD = 80.0
# Character n-gram agreement on phonetic keys, from the same 0.8 rule.
NGRAM_THRESHOLD = 0.8

# Function words score 0.9 against short names ("aur" vs "Gauri", "ka" vs
# "Kavita"). They are never a name or a village, so they are refused before any
# tier runs; the build measurement is in docs/NLP_RESULTS.md.
FUNCTION_WORDS = frozenset(
    {
        "ka", "ki", "ke", "ko", "me", "mein", "se", "ne", "par", "aur", "ya",
        "hai", "hain", "tha", "thi", "the", "ho", "hoga", "aaj", "kal", "phir",
        "bahut", "theek", "kya", "nahi", "nahin", "ji", "bhai", "didi", "devi",
        "sahib", "behen", "ben", "kumar", "singh", "gaon", "village",
        "का", "की", "के", "को", "में",
        "से", "ने", "पर", "और", "है", "हैं",
        "था", "थी", "नहीं", "क्या", "गांव",
    }
)
EXACT_KEY_SCORE = 0.95


def _load_json(name: str) -> object:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def symptom_phrases() -> dict[str, str]:
    """Phrase to canonical code, longest phrase first so longer phrases win."""
    raw = _load_json("symptoms.json")
    assert isinstance(raw, dict)
    phrases: dict[str, str] = {}
    for code, synonyms in raw.items():
        if code.startswith("_") or not isinstance(synonyms, list):
            continue
        for synonym in synonyms:
            phrases[str(synonym).lower()] = code

    # Devanagari symptom phrases live in their own file, written by hand and
    # awaiting native review (docs/QUESTIONS.md Q-003).
    devanagari = _load_json("devanagari.json")
    assert isinstance(devanagari, dict)
    for phrase, code in devanagari.get("symptoms", {}).items():
        phrases[str(phrase)] = str(code)

    # Longest first: "doodh nahi pee raha" must beat any shorter overlap.
    return dict(sorted(phrases.items(), key=lambda item: len(item[0]), reverse=True))


@lru_cache(maxsize=1)
def canonical_symptoms() -> tuple[str, ...]:
    raw = _load_json("symptoms.json")
    assert isinstance(raw, dict)
    return tuple(key for key in raw if not key.startswith("_"))


@lru_cache(maxsize=1)
def names() -> tuple[str, ...]:
    raw = _load_json("names.json")
    assert isinstance(raw, list)
    return tuple(str(name) for name in raw)


@lru_cache(maxsize=1)
def villages() -> tuple[str, ...]:
    raw = _load_json("villages.json")
    assert isinstance(raw, list)
    return tuple(str(village) for village in raw)


@lru_cache(maxsize=1)
def visit_keywords() -> dict[str, tuple[str, ...]]:
    raw = _load_json("visit_types.json")
    assert isinstance(raw, dict)
    return {
        kind: tuple(str(word).lower() for word in words)
        for kind, words in raw.items()
        if not kind.startswith("_")
    }


def replace_symptom_phrases(text: str) -> tuple[str, list[str]]:
    """Replace known symptom phrases with their canonical code.

    Returns the text and the replacements made, so the normaliser can report them.
    """
    changes: list[str] = []
    for phrase, code in symptom_phrases().items():
        pattern = START + re.escape(phrase) + END
        text, count = re.subn(pattern, code, text)
        if count and phrase != code:
            changes.append(f"{phrase}->{code}")
    return text, changes


@lru_cache(maxsize=64)
def _key_index(choices: tuple[str, ...]) -> dict[str, str]:
    """Phonetic key to choice. The first choice wins a collision, deterministically."""
    index: dict[str, str] = {}
    for choice in choices:
        index.setdefault(phonetic_key(choice), choice)
    return index


def _key_match(
    query: str, choices: tuple[str, ...], mode: MatchMode
) -> tuple[str, float] | None:
    """Exact key, then n-gram Dice at 0.8 or above. No fuzzy score is involved."""
    if mode == "fuzzy" or not query or not choices:
        return None
    key = phonetic_key(query)
    if not key:
        return None
    index = _key_index(choices)
    if key in index:
        return index[key], EXACT_KEY_SCORE
    if mode == "phonetic":
        return None
    best: tuple[str, float] | None = None
    for candidate_key, choice in index.items():
        score = dice(key, candidate_key)
        if score >= NGRAM_THRESHOLD and (best is None or score > best[1]):
            best = (choice, score)
    if best is not None:
        return best

    # Cross-script spellings differ only in where the schwa is written, so the
    # consonant frame is compared last. It is an equality test, not a score.
    frame = skeleton(key)
    if len(frame) >= 3:
        for candidate_key, choice in index.items():
            if skeleton(candidate_key) == frame:
                # Equality of the consonant frame, not a similarity score, so it
                # scores like an exact key and survives the name-tier 0.9 guard.
                return choice, EXACT_KEY_SCORE
    return None


def best_fuzzy(
    query: str,
    choices: tuple[str, ...],
    threshold: float = FUZZY_THRESHOLD,
    mode: MatchMode = "ngram",
) -> tuple[str, float] | None:
    """Closest choice above the threshold, with its score scaled to 0..1.

    Order: exact phonetic key (0.95), then character n-gram Dice on keys (0.8),
    then rapidfuzz. `mode` exists so the ablation can measure each tier.
    """
    if not query or not choices or query.lower() in FUNCTION_WORDS:
        return None

    for choice in choices:
        if choice.lower() == query.lower():
            return choice, 1.0

    keyed = _key_match(query, choices, mode)
    if keyed is not None:
        return keyed

    # Compare case-insensitively. Transcripts are lowercased by the normaliser but
    # the seed lists are capitalised, and a case difference alone must not cost a
    # match: "sunitha" vs "Sunita" scores 71 case-sensitive and 92 lowercase.
    lowered = [choice.lower() for choice in choices]
    result = process.extractOne(
        query.lower(), lowered, scorer=fuzz.WRatio, score_cutoff=threshold
    )
    if result is None:
        return None

    _match, score, index = result
    return str(choices[index]), float(score) / 100.0


def best_name(query: str, mode: MatchMode = "ngram") -> tuple[str, float] | None:
    """Closest name in the demo list, with stricter rules for short tokens.

    Short tokens are where fuzzy matching produces silent wrong answers: "me"
    scored above the threshold against "Meena" and turned a village sentence into
    a patient name. Below four characters only an exact match counts. Four and
    five characters use plain `ratio`, which does not reward partial overlap the
    way `WRatio` does.
    """
    if not query:
        return None

    for name in names():
        if name.lower() == query.lower():
            return name, 1.0

    if len(query) < 4:
        # A phonetic key match is exact comparison, not a similarity score, so it
        # is allowed for short tokens (राम and raam share a key).
        keyed = _key_match(query, names(), mode)
        if keyed is not None:
            return keyed
        return None

    keyed = _key_match(query, names(), mode)
    if keyed is not None:
        return keyed

    lowered = [name.lower() for name in names()]
    scorer = fuzz.ratio if len(query) <= 5 else fuzz.WRatio
    result = process.extractOne(
        query.lower(), lowered, scorer=scorer, score_cutoff=FUZZY_THRESHOLD
    )
    if result is None:
        return None

    _match, score, index = result
    match = str(names()[index])
    # A partial-ratio score can reward a name that is a fragment of the query:
    # "sangeeta" scored above the threshold against "Geeta" and renamed the
    # patient. A different length by more than two characters is not a variant.
    if abs(len(match) - len(query)) > 2:
        return None
    return match, float(score) / 100.0


def detect_visit_kind(text: str) -> str:
    """Infer the visit kind from context words.

    Newborn is checked first: a note about a ten-day-old baby may also mention the
    mother's months, and the baby's danger rules are the ones that matter there.
    """
    for kind in ("newborn", "antenatal", "immunisation"):
        for keyword in visit_keywords().get(kind, ()):
            if keyword in text:
                return kind
    return "general"
