"""NLP-2: the n-gram model, rescoring, and the extractor's use of the best text."""

from __future__ import annotations

from datetime import date

from app.api.extract import extract_response
from app.nlp.ngram import corpus, plausibility, rescore, score
from app.schemas import Alternative, ExtractRequest


def test_the_corpus_is_seeded_and_non_empty() -> None:
    assert len(corpus()) == 600
    assert corpus()[0] == corpus()[0]


def test_a_domain_sentence_scores_above_a_garbled_one() -> None:
    good = "sunita 7 mahine bp 150/100 gaon rampur"
    bad = "zxqv blorf 7 mahine bp 150/100 gaon zzzz"
    assert score(good) > score(bad)
    assert plausibility(good) > plausibility(bad)


def test_rescore_returns_every_unique_alternative_best_first() -> None:
    rows = rescore(["sunita rampur", "sunita rampoor", "sunita rampur"])
    assert len(rows) == 2
    assert rows[0].score >= rows[1].score
    assert rows[0].text == "sunita rampur"


def test_a_reported_asr_score_still_matters() -> None:
    rows = rescore(["rampur sunita", "sunita rampur"], [1.0, 0.1])
    assert rows[0].text == "rampur sunita"


def test_extraction_uses_the_better_alternative() -> None:
    response = extract_response(
        ExtractRequest(
            transcript="sunita gaon rampuur",
            alternatives=[
                Alternative(text="sunita gaon rampuur", confidence=0.0),
                Alternative(text="sunita gaon rampur", confidence=0.0),
            ],
            lang="hinglish",
            asr_confidence=0.8,
            noise_level="low",
            today=date(2026, 12, 7),
        )
    )
    name = next(field for field in response.fields if field.name == "name")
    village = next(field for field in response.fields if field.name == "village")
    assert name.value == "Sunita"
    assert village.value == "Rampur"
