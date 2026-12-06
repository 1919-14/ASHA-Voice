"""NLP-3: a BIO tagger with an averaged perceptron and Viterbi decoding.

Pure Python, no new dependency. The model is a JSON file trained on a seeded
synthetic corpus (`app.nlp.tagger_train`); this module only loads it and decodes.
It is a cascade tier, not the primary extractor: the rules stay the source of
truth, and the tagger is consulted only when the rules missed a required field.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from app.nlp.normalizer import normalize

MODEL_PATH = Path(__file__).resolve().parent.parent / "data" / "tagger_model.json"

TAGS: tuple[str, ...] = (
    "O",
    "B-NAME",
    "I-NAME",
    "B-VILLAGE",
    "I-VILLAGE",
    "B-RELATION",
    "I-RELATION",
    "B-TITLE",
    "I-TITLE",
)

TITLES = frozenset({"ji", "jee", "sahab", "saheb", "sahib", "devi", "bhai", "didi", "ben"})
RELATIONS = frozenset(
    {"wife", "husband", "pati", "patni", "beti", "beta", "maa", "papa", "behen", "bhai"}
)


@dataclass(frozen=True)
class Span:
    text: str
    tag: str
    start: int
    end: int


@dataclass(frozen=True)
class Model:
    tags: tuple[str, ...]
    weights: dict[str, dict[str, float]]
    transitions: dict[str, dict[str, float]]


def tokens(text: str) -> list[str]:
    return [token for token in normalize(text).text.split() if token]


def shape(token: str) -> str:
    if token.isdigit():
        return "dd"
    if any(character.isdigit() for character in token):
        return "alnum"
    if token[:1].isupper():
        return "Xx"
    return "xx"


def features(words: list[str], index: int) -> list[str]:
    """Orthographic and context features. No template identity is used."""
    word = words[index]
    lower = word.lower()
    previous = words[index - 1].lower() if index > 0 else "<s>"
    following = words[index + 1].lower() if index + 1 < len(words) else "</s>"
    parts = [
        "bias",
        f"w={lower}",
        f"shape={shape(word)}",
        f"prev={previous}",
        f"next={following}",
        f"prev_shape={shape(previous) if previous not in {'<s>'} else '<s>'}",
        f"next_shape={shape(following) if following not in {'</s>'} else '</s>'}",
    ]
    for size in (1, 2, 3):
        if len(lower) >= size:
            parts.append(f"pre{size}={lower[:size]}")
            parts.append(f"suf{size}={lower[-size:]}")
    if lower in TITLES:
        parts.append("is_title")
    if lower in RELATIONS:
        parts.append("is_relation")
    if any(character.isdigit() for character in lower):
        parts.append("has_digit")
    return parts


def _emission(model: Model, tag: str, feats: list[str]) -> float:
    table = model.weights.get(tag, {})
    return sum(table.get(feature, 0.0) for feature in feats)


def _transition(model: Model, previous: str, tag: str) -> float:
    return model.transitions.get(previous, {}).get(tag, 0.0)


def viterbi(model: Model, feats: list[list[str]]) -> list[str]:
    if not feats:
        return []
    scores: dict[str, float] = {}
    back: list[dict[str, str]] = []
    for tag in model.tags:
        scores[tag] = _transition(model, "<s>", tag) + _emission(model, tag, feats[0])
    back.append({tag: "<s>" for tag in model.tags})

    for position in range(1, len(feats)):
        next_scores: dict[str, float] = {}
        next_back: dict[str, str] = {}
        for tag in model.tags:
            best_previous: str | None = None
            best_score = float("-inf")
            for previous in model.tags:
                candidate = (
                    scores[previous]
                    + _transition(model, previous, tag)
                    + _emission(model, tag, feats[position])
                )
                if candidate > best_score:
                    best_score = candidate
                    best_previous = previous
            assert best_previous is not None
            next_scores[tag] = best_score
            next_back[tag] = best_previous
        scores = next_scores
        back.append(next_back)

    last = max(model.tags, key=lambda tag: scores[tag])
    path = [last]
    for position in range(len(feats) - 1, 0, -1):
        path.append(back[position][path[-1]])
    path.reverse()
    return path


def load(path: Path = MODEL_PATH) -> Model | None:
    """Load the committed model; `None` means the tier is unavailable."""
    if not path.exists():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        return Model(
            tags=tuple(payload["tags"]),
            weights={
                str(tag): {str(feature): float(value) for feature, value in table.items()}
                for tag, table in payload["weights"].items()
            },
            transitions={
                str(previous): {str(tag): float(value) for tag, value in table.items()}
                for previous, table in payload["transitions"].items()
            },
        )
    except (OSError, ValueError, KeyError):
        return None


def predict(text: str, model: Model | None = None) -> list[Span]:
    """Tag spans with BIO tags. Empty when no model is shipped."""
    current = model or load()
    if current is None:
        return []
    words = tokens(text)
    if not words:
        return []
    tags = viterbi(current, [features(words, index) for index in range(len(words))])
    spans: list[Span] = []
    index = 0
    while index < len(words):
        tag = tags[index]
        if tag == "O":
            index += 1
            continue
        prefix, entity = tag.split("-", 1)
        end = index + 1
        while end < len(words) and tags[end] == f"I-{entity}":
            end += 1
        spans.append(Span(" ".join(words[index:end]), entity, index, end))
        index = end
    return spans


def first_entity(text: str, entity: str, model: Model | None = None) -> str | None:
    for span in predict(text, model):
        if span.tag == entity:
            return span.text
    return None
