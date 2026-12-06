"""NLP-2: a small n-gram language model for rescoring ASR alternatives.

Pure Python and shipped in the image: a bigram/trigram model with add-k smoothing,
trained on a seeded corpus of domain sentences generated from the same name,
village and symptom lists the rules use. No download, no training step at request
time beyond the cached corpus.

`score` returns a per-token likelihood in [0, 1]; `rescore` combines it with ASR
confidence and a domain-plausibility term. The weights are stated assumptions, not
fitted numbers, and the evaluation is on a simulated corpus.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.nlp.normalizer import normalize

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

SEED = 42
CORPUS_SIZE = 600
ADD_K = 0.1
LM_WEIGHT = 0.45
ASR_WEIGHT = 0.45
PLAUSIBILITY_WEIGHT = 0.10

# Ordinary domain words. Tokens outside this list and outside the generated
# corpus still contribute to the LM through the unknown token, but they lower
# the plausibility term; that is what makes a garbled alternative lose.
COMMON = (
    "sunita meena kavita anita radha pooja lakshmi sangeeta nisha rekha",
    "rampur sultanpur barwani kotri devgaon bhilwara nandpur chandpur sitapur mahua",
    "gaon village mahine mahina hafte hafta din bachcha bachche ka ki ke ko me mein",
    "se aayi aaya hai hain tha thi bp pressure sugar weight vajan vajan kilo",
    "bukhar khansi sar dard ulti doodh nahi pee raha rahi polio bcg dtp",
    "tika teeka visit agli agla aaj kal theek control bimari thyroid stroke",
)

COMMON_WORDS = frozenset(" ".join(COMMON).split())

UNKNOWN = "<unk>"
START = "<s>"
END = "</s>"


@dataclass(frozen=True)
class Rescored:
    text: str
    asr: float
    lm: float
    plausibility: float
    score: float


def _load(name: str) -> object:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


def _words(text: str) -> list[str]:
    return [token for token in normalize(text).text.split() if token]


@lru_cache(maxsize=1)
def corpus() -> tuple[str, ...]:
    """A repeatable domain corpus, generated rather than curated."""
    import random

    names = _load("names.json")
    villages = _load("villages.json")
    symptoms = _load("symptoms.json")
    assert isinstance(names, list) and isinstance(villages, list)
    assert isinstance(symptoms, dict)

    name_list = [str(item) for item in names][:30] or ["sunita"]
    village_list = [str(item) for item in villages][:30] or ["rampur"]
    symptom_phrases = [
        str(phrase)
        for code, phrases in symptoms.items()
        if not code.startswith("_") and isinstance(phrases, list)
        for phrase in phrases
    ][:20] or ["bukhar"]

    rng = random.Random(SEED)
    sentences: list[str] = []
    for _ in range(CORPUS_SIZE):
        name = rng.choice(name_list)
        village = rng.choice(village_list)
        kind = rng.choice(("antenatal", "newborn", "general"))
        parts = [name]
        if kind == "antenatal":
            parts.append(f"{rng.choice((3, 4, 5, 6, 7, 8, 9))} mahine")
        elif kind == "newborn":
            parts.append(f"{rng.choice((7, 14, 21, 28))} din ka bachcha")
        parts.append(f"BP {rng.choice((110, 120, 130, 140, 150))}/{rng.choice((70, 80, 90, 100))}")
        if rng.random() < 0.35:
            parts.append(f"sugar {rng.choice((90, 120, 150, 200, 250))}")
        if rng.random() < 0.4:
            parts.append(f"{rng.choice(symptom_phrases)} hai")
        parts.append(f"gaon {village}")
        sentences.append(" ".join(parts))
    return tuple(sentences)


@lru_cache(maxsize=1)
def _counts() -> tuple[dict[tuple[str, ...], int], set[str]]:
    unigrams: dict[tuple[str, ...], int] = {}
    vocabulary: set[str] = set()
    for sentence in corpus():
        tokens = [START, *_words(sentence), END]
        for index, token in enumerate(tokens):
            vocabulary.add(token)
            for order in (1, 2, 3):
                if index + 1 >= order:
                    key = tuple(tokens[index + 1 - order : index + 1])
                    unigrams[key] = unigrams.get(key, 0) + 1
    return unigrams, vocabulary


def _probability(history: tuple[str, ...], token: str) -> float:
    counts, vocabulary = _counts()
    context_hits = counts.get(history, 0)
    joint = counts.get((*history, token), 0)
    denominator = context_hits + ADD_K * (len(vocabulary) + 1)
    if denominator <= 0:
        return 1.0 / (len(vocabulary) + 1)
    return (joint + ADD_K) / denominator


@lru_cache(maxsize=4096)
def score(text: str) -> float:
    """Average per-token likelihood in [0, 1]; higher means more fluent."""
    tokens = [START, *_words(text), END]
    if len(tokens) <= 1:
        return 0.0
    total = 0.0
    for index in range(2, len(tokens)):
        history = tuple(tokens[max(0, index - 2) : index])
        probability = _probability(history, tokens[index])
        total += math.log(max(probability, 1e-12))
    return math.exp(total / (len(tokens) - 2))


@lru_cache(maxsize=4096)
def plausibility(text: str) -> float:
    """How much of the sentence is made of words this domain expects."""
    tokens = _words(text)
    if not tokens:
        return 0.0
    known = COMMON_WORDS | _counts()[1]
    hits = sum(1 for token in tokens if token in known or any(ch.isdigit() for ch in token))
    return hits / len(tokens)


def rescore(
    alternatives: list[str] | tuple[str, ...],
    asr_scores: list[float] | tuple[float, ...] | None = None,
    default_asr: float = 0.8,
) -> list[Rescored]:
    """Rank alternatives by ASR, LM and domain plausibility; best first.

    An ASR score of 0 means the browser did not report one, not that the text is
    impossible, so the visit-level default is used for that alternative.
    """
    seen: set[str] = set()
    rows: list[Rescored] = []
    for index, text in enumerate(alternatives):
        if not text.strip() or text in seen:
            continue
        seen.add(text)
        raw = asr_scores[index] if asr_scores and index < len(asr_scores) else default_asr
        asr = float(raw) if raw else default_asr
        asr = min(max(asr, 0.0), 1.0)
        lm = score(text)
        plausible = plausibility(text)
        combined = ASR_WEIGHT * asr + LM_WEIGHT * lm + PLAUSIBILITY_WEIGHT * plausible
        rows.append(Rescored(text, asr, lm, plausible, combined))
    rows.sort(key=lambda row: row.score, reverse=True)
    return rows
