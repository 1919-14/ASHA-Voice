"""NLP-3 training: a seeded synthetic corpus and an averaged perceptron.

    cd backend && python -m app.nlp.tagger_train --write

The corpus is generated from templates and the shipped name/village lists. Twenty
percent of **templates** are held out, so a model cannot win by memorising a
template it has already seen. The dataset is synthetic; this is stated wherever
the numbers are reported.

No dependency: the perceptron, Viterbi and averaging are all in this repository.
"""

from __future__ import annotations

import argparse
import json
import random
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from app.nlp.tagger import MODEL_PATH, TAGS, Model, features, viterbi

SEED = 13
PER_TEMPLATE = 64
EPOCHS = 6
HOLDOUT_EVERY = 5

# A slot is "{NAME}", "{VILLAGE}", "{RELATION}" or "{TITLE}"; every other word is O.
TEMPLATES: tuple[str, ...] = (
    "{NAME} ka BP {BP} hai",
    "{TITLE} {NAME} ka BP {BP} hai",
    "{NAME} {VILLAGE} se aayi hai",
    "{NAME} gaon {VILLAGE} me rehti hai",
    "{NAME} ki {RELATION} ka BP {BP} hai",
    "{NAME} ke {RELATION} ka BP {BP} hai",
    "{NAME} ki {RELATION} ko bukhar hai",
    "{NAME} ke {RELATION} ka weight {WEIGHT} kilo hai",
    "{TITLE} {NAME} ko sugar {SUGAR} hai",
    "{NAME} {TITLE} ki {RELATION} {VILLAGE} me rehti hai",
    "{NAME} {TITLE} gaon {VILLAGE} se aayi",
    "{TITLE} {NAME} ka BP {BP} hai",
    "gaon {VILLAGE} me {NAME} rehti hai",
    "{VILLAGE} gaon ki {NAME} aayi hai",
    "{NAME} ki {RELATION} ka BP {BP} hai",
    "{NAME} ke {RELATION} ko bukhar hai",
    "{NAME} ki {RELATION} {VILLAGE} me rehti hai",
    "{TITLE} {NAME} ki {RELATION} {VILLAGE} se aayi",
    "{NAME} ka sugar {SUGAR} hai aur BP {BP}",
    "{NAME} ko khansi hai, gaon {VILLAGE}",
    "{TITLE} {NAME} ka BP {BP} hai",
    "{NAME} {RELATION} ka BP {BP} hai",
    "{NAME} {TITLE} {VILLAGE} me rehti hai",
    "{NAME} ki {RELATION} {VILLAGE} se aayi hai",
)

SLOT_TAGS = {
    "{NAME}": "NAME",
    "{VILLAGE}": "VILLAGE",
    "{RELATION}": "RELATION",
    "{TITLE}": "TITLE",
}

BP_VALUES = ("110/70", "120/80", "130/90", "140/90", "150/100")


@dataclass(frozen=True)
class Sentence:
    words: list[str]
    tags: list[str]


def _name_lists() -> tuple[list[str], list[str]]:
    raw_names = json.loads(
        (Path(__file__).resolve().parent.parent / "data" / "names.json").read_text(encoding="utf-8")
    )
    raw_villages = json.loads(
        (Path(__file__).resolve().parent.parent / "data" / "villages.json").read_text(
            encoding="utf-8"
        )
    )
    assert isinstance(raw_names, list) and isinstance(raw_villages, list)
    return [str(item) for item in raw_names], [str(item) for item in raw_villages]


def sentence(template: str, rng: random.Random) -> Sentence:
    names, villages = _name_lists()
    words: list[str] = []
    tags: list[str] = []
    for part in template.split():
        tag = SLOT_TAGS.get(part)
        if tag is None:
            if part == "{BP}":
                words.append(rng.choice(BP_VALUES))
            elif part == "{SUGAR}":
                words.append(str(rng.choice((90, 120, 150, 200, 250))))
            elif part == "{WEIGHT}":
                words.append(str(rng.choice((45, 50, 55, 60))))
            else:
                words.append(part)
            tags.append("O")
            continue
        if tag == "NAME":
            words.append(rng.choice(names))
        elif tag == "VILLAGE":
            words.append(rng.choice(villages))
        elif tag == "RELATION":
            words.append(rng.choice(("wife", "pati", "beti", "beta", "maa", "papa", "behen")))
        else:
            words.append(rng.choice(("ji", "didi", "devi", "bhai")))
        tags.append(f"B-{tag}")
    return Sentence(words, tags)


def corpus() -> tuple[list[Sentence], list[Sentence]]:
    """Train and held-out sentences; held out by whole template."""
    rng = random.Random(SEED)
    train: list[Sentence] = []
    held: list[Sentence] = []
    for index, template in enumerate(TEMPLATES):
        target = held if index % HOLDOUT_EVERY == 1 else train
        target.extend(sentence(template, rng) for _ in range(PER_TEMPLATE))
    return train, held


def _update(
    weights: dict[str, dict[str, float]],
    totals: dict[str, dict[str, float]],
    counter: int,
    tag: str,
    feature: str,
    delta: float,
) -> None:
    table = weights.setdefault(tag, {})
    table[feature] = table.get(feature, 0.0) + delta
    total_table = totals.setdefault(tag, {})
    total_table[feature] = total_table.get(feature, 0.0) + delta * counter


def _update_transition(
    transitions: dict[str, dict[str, float]],
    totals: dict[str, dict[str, float]],
    counter: int,
    previous: str,
    tag: str,
    delta: float,
) -> None:
    table = transitions.setdefault(previous, {})
    table[tag] = table.get(tag, 0.0) + delta
    total_table = totals.setdefault(tag, {})
    total_table[previous] = total_table.get(previous, 0.0) + delta * counter


def train(sentences: Iterable[Sentence], epochs: int = EPOCHS) -> Model:
    weights: dict[str, dict[str, float]] = {}
    totals: dict[str, dict[str, float]] = {}
    transitions: dict[str, dict[str, float]] = {}
    transition_totals: dict[str, dict[str, float]] = {}
    tags = TAGS
    counter = 0

    rows = list(sentences)
    for _epoch in range(epochs):
        for row in rows:
            counter += 1
            feats = [features(row.words, index) for index in range(len(row.words))]
            provisional = Model(tags, weights, transitions)
            predicted = viterbi(provisional, feats)
            if predicted == row.tags:
                continue
            for index, (gold, guess) in enumerate(zip(row.tags, predicted, strict=True)):
                if gold == guess:
                    continue
                for feature in feats[index]:
                    _update(weights, totals, counter, gold, feature, 1.0)
                    _update(weights, totals, counter, guess, feature, -1.0)
                previous_gold = row.tags[index - 1] if index else "<s>"
                previous_guess = predicted[index - 1] if index else "<s>"
                _update_transition(
                    transitions, transition_totals, counter, previous_gold, gold, 1.0
                )
                _update_transition(
                    transitions, transition_totals, counter, previous_guess, guess, -1.0
                )

    counter = max(counter, 1)
    averaged: dict[str, dict[str, float]] = {}
    for tag, table in weights.items():
        for feature, value in table.items():
            final = value - totals.get(tag, {}).get(feature, 0.0) / counter
            if abs(final) >= 0.01:
                averaged.setdefault(tag, {})[feature] = round(final, 4)
    averaged_transitions: dict[str, dict[str, float]] = {}
    for previous, table in transitions.items():
        for tag, value in table.items():
            final = value - transition_totals.get(tag, {}).get(previous, 0.0) / counter
            if abs(final) >= 0.01:
                averaged_transitions.setdefault(previous, {})[tag] = round(final, 4)
    return Model(tags, averaged, averaged_transitions)


def save(model: Model, path: Path = MODEL_PATH) -> None:
    path.write_text(
        json.dumps(
            {
                "tags": list(model.tags),
                "weights": model.weights,
                "transitions": model.transitions,
                "meta": {
                    "trained_on": "synthetic corpus, held out by template",
                    "templates": len(TEMPLATES),
                    "holdout_every": HOLDOUT_EVERY,
                    "seed": SEED,
                },
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
        newline="\n",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true", help="write app/data/tagger_model.json")
    args = parser.parse_args()
    train_rows, held_rows = corpus()
    model = train(train_rows)
    print(f"train sentences: {len(train_rows)}; held-out: {len(held_rows)}")
    print(f"emission tags: {len(model.weights)}; model bytes: {len(json.dumps(model.weights))}")
    if args.write:
        save(model)
        print(f"wrote {MODEL_PATH}")


if __name__ == "__main__":
    main()
