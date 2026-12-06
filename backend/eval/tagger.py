"""NLP-3 evaluation: held-out templates and messy fixtures, tagger vs rules.

    python -m eval.tagger

The corpus is synthetic and held out by template. The messy fixtures are the
owner-style transcripts in `tests/fixtures/messy_transcripts.json`; they are not
human recordings either, but they were written by hand.

Rules are the product's extractor (`app.nlp.extractor`), so this compares the
tagger tier with the tier it would support, not with an imaginary baseline.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from app.nlp.extractor import extract
from app.nlp.tagger import load, predict
from app.nlp.tagger_train import corpus

TODAY = date(2026, 12, 1)


def _spans(tags: list[str]) -> set[tuple[int, int, str]]:
    spans: set[tuple[int, int, str]] = set()
    current: list | None = None
    for index, tag in enumerate(tags):
        if tag.startswith("B-"):
            if current:
                spans.add(tuple(current))
            current = [index, index + 1, tag[2:]]
        elif tag.startswith("I-") and current:
            current[1] = index + 1
        else:
            if current:
                spans.add(tuple(current))
                current = None
    if current:
        spans.add(tuple(current))
    return spans  # type: ignore[return-value]


def _predicted_tags(text: str) -> list[str]:
    words = text.split()
    tags = ["O"] * len(words)
    for span in predict(text):
        for index in range(span.start, span.end):
            tags[index] = ("B-" if index == span.start else "I-") + span.tag
    return tags


def _prf(
    true_positive: int, false_positive: int, false_negative: int
) -> tuple[float, float, float]:
    precision = (
        true_positive / (true_positive + false_positive)
        if true_positive + false_positive
        else 0.0
    )
    recall = (
        true_positive / (true_positive + false_negative)
        if true_positive + false_negative
        else 0.0
    )
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return precision, recall, f1


def _token_prf(rows: list[tuple[list[str], list[str]]]) -> tuple[float, float, float]:
    true_positive = false_positive = false_negative = 0
    for gold, predicted in rows:
        for want, got in zip(gold, predicted, strict=True):
            entity_want = want != "O"
            entity_got = got != "O"
            if entity_want and entity_got and want == got:
                true_positive += 1
            else:
                false_positive += int(entity_got)
                false_negative += int(entity_want)
    return _prf(true_positive, false_positive, false_negative)


def _entity_prf(pairs: list[tuple[set, set]]) -> tuple[float, float, float]:
    true_positive = sum(len(gold & got) for gold, got in pairs)
    false_positive = sum(len(got - gold) for gold, got in pairs)
    false_negative = sum(len(gold - got) for gold, got in pairs)
    return _prf(true_positive, false_positive, false_negative)


def held_out() -> tuple[tuple[float, float, float], tuple[float, float, float]]:
    model = load()
    if model is None:
        raise SystemExit("no model; run python -m app.nlp.tagger_train --write")
    _train, held = corpus()
    token_rows = []
    entity_pairs = []
    for row in held:
        predicted = _predicted_tags(" ".join(row.words))
        token_rows.append((row.tags, predicted))
        gold = _spans(row.tags)
        got = _spans(predicted)
        entity_pairs.append((gold, got))
    return _token_prf(token_rows), _entity_prf(entity_pairs)


def messy() -> dict[str, tuple[float, float, float]]:
    path = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "messy_transcripts.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    tagger_pairs = []
    rule_pairs = []
    for row in rows:
        expected = row.get("expected", {})
        gold = set()
        text = row["transcript"]
        words = text.split()
        for name in ("name", "village"):
            value = expected.get(name)
            if not value:
                continue
            lowered = str(value).lower()
            for index, word in enumerate(words):
                if word.lower().strip(",") == lowered:
                    gold.add((index, index + 1, name.upper()))
        if not gold:
            continue
        predicted = _spans(_predicted_tags(text))
        got = {(start, end, tag) for start, end, tag in predicted if tag in {"NAME", "VILLAGE"}}
        tagger_pairs.append((gold, got))
        extraction = extract(text, TODAY)
        rule_spans = set()
        for name in ("name", "village"):
            candidate = extraction.candidates.get(name)
            if candidate is None:
                continue
            for index, word in enumerate(words):
                if word.lower().strip(",") == str(candidate.value).lower():
                    rule_spans.add((index, index + 1, name.upper()))
        rule_pairs.append((gold, rule_spans))
    return {"tagger": _entity_prf(tagger_pairs), "rules": _entity_prf(rule_pairs)}


def table() -> str:
    token, entity = held_out()
    messy_scores = messy()
    rules = messy_scores["rules"]
    tagger = messy_scores["tagger"]
    return "\n".join(
        [
            "## Perceptron tagger (NLP-3, synthetic corpus)",
            "",
            "Held out by whole template (20% of templates); 320 sentences.",
            "",
            "| Measure | Precision | Recall | F1 |",
            "|---|---|---|---|",
            f"| Held-out token F1 (entity tags) | {token[0] * 100:.1f}% "
            f"| {token[1] * 100:.1f}% | {token[2] * 100:.1f}% |",
            f"| Held-out entity F1 | {entity[0] * 100:.1f}% "
            f"| {entity[1] * 100:.1f}% | {entity[2] * 100:.1f}% |",
            "",
            "Name/village entity F1 on the 84 hand-written messy fixtures:",
            "",
            "| System | Precision | Recall | F1 |",
            "|---|---|---|---|",
            f"| Rules (shipped extractor) | {rules[0] * 100:.1f}% "
            f"| {rules[1] * 100:.1f}% | {rules[2] * 100:.1f}% |",
            f"| Tagger (cascade tier only) | {tagger[0] * 100:.1f}% "
            f"| {tagger[1] * 100:.1f}% | {tagger[2] * 100:.1f}% |",
            "",
            "The corpus is synthetic. The tagger is not the primary extractor: it is a",
            "cascade tier, consulted only when a required field is missing or non-green.",
            "",
        ]
    )


def main() -> None:
    text = table()
    print(text)
    target = Path(__file__).resolve().parents[2] / "docs" / "NLP_RESULTS.md"
    body = target.read_text(encoding="utf-8")
    begin, end = "<!-- tagger:begin -->", "<!-- tagger:end -->"
    block = f"{begin}\n{text}{end}\n"
    if begin in body and end in body:
        head, rest = body.split(begin, 1)
        _old, tail = rest.split(end, 1)
        body = head + block + tail
    else:
        body = body.rstrip() + "\n\n" + block
    target.write_text(body, encoding="utf-8", newline="\n")
    print(f"written to {target}")


if __name__ == "__main__":
    main()
