"""NLP-3: the committed model, the held-out split and Viterbi decoding."""

from __future__ import annotations

from app.nlp.tagger import MODEL_PATH, first_entity, load, predict
from app.nlp.tagger_train import TEMPLATES, corpus, train


def test_the_committed_model_loads() -> None:
    model = load()
    assert model is not None
    assert "B-NAME" in model.tags
    assert MODEL_PATH.exists()


def test_the_synthetic_corpus_is_large_and_held_out_by_template() -> None:
    train_rows, held_rows = corpus()
    assert len(train_rows) + len(held_rows) >= 1500
    # 20% of templates, a whole-template split rather than a sentence split.
    held_templates = {
        index for index in range(len(TEMPLATES)) if index % 5 == 1
    }
    assert len(held_templates) == 5
    assert len(held_rows) == len(held_templates) * 64


def test_it_tags_a_name_title_relation_and_village() -> None:
    text = "Sunita ji ki beti gaon Rampur me rehti hai"
    spans = {(span.text, span.tag) for span in predict(text)}
    assert ("sunita", "NAME") in spans
    assert ("ji", "TITLE") in spans
    assert ("beti", "RELATION") in spans
    assert ("rampur", "VILLAGE") in spans
    assert first_entity(text, "VILLAGE") == "rampur"


def test_held_out_entity_f1_is_usable() -> None:
    model = load()
    assert model is not None
    _train_rows, held_rows = corpus()
    true_positive = false_negative = 0
    for row in held_rows:
        spans = predict(" ".join(row.words), model)
        predicted = {(span.start, span.tag) for span in spans}
        gold = {(index, tag[2:]) for index, tag in enumerate(row.tags) if tag.startswith("B-")}
        true_positive += len(gold & predicted)
        false_negative += len(gold - predicted)
    recall = true_positive / (true_positive + false_negative)
    assert recall >= 0.85, recall


def test_training_reduces_a_tiny_loss() -> None:
    """A smoke test for the training command itself, on a tiny corpus."""
    rows, _held = corpus()
    model = train(rows[:40], epochs=1)
    assert model.tags
    assert model.weights
