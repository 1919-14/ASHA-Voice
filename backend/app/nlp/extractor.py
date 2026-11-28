"""Field extraction.

Takes the normalised transcript and returns a candidate per field with its value,
where it was found, and how confidently it was matched. Plausibility and scoring
happen later; this module only reports what the text says.

`match_type` matters downstream: `strict` means the text named the field
("BP 150/100"), `loose` means it was inferred from shape alone ("150/100"). A loose
match is read back more often, which is the whole point of the product.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Literal

from app.nlp import lexicon
from app.nlp.normalizer import NormalizedText, normalize
from app.nlp.patterns import END, START

MatchType = Literal["strict", "loose"]

MONTHS_RE = re.compile(
    START + r"(\d{1,2})\s*(?:mahine|mahina|mah|month|months|महीने|माह)" + END
)
WEEKS_RE = re.compile(
    START + r"(\d{1,2})\s*(?:hafte|haftha|hafta|week|weeks|हफ्ते|सप्ताह)" + END
)
BABY_DAYS_RE = re.compile(
    START + r"(\d{1,3})\s*(?:din\s+ka|din\s+ki|days?\s+old|दिन\s+का)" + END
)

BP_STRICT_RE = re.compile(
    START
    + r"(?:bp|blood pressure|बीपी|रक्तचाप)"
    + END
    + r"\D{0,15}?(\d{2,3})\s*/\s*(\d{2,3})"
    + END
)
BP_LOOSE_RE = re.compile(START + r"(\d{2,3})\s*/\s*(\d{2,3})" + END)

WEIGHT_RE = re.compile(
    START + r"(?:weight|vajan|wajan|वजन)" + END + r"\D{0,10}?(\d{1,3}(?:\.\d)?)"
)
WEIGHT_KILO_RE = re.compile(
    START + r"(\d{1,3}(?:\.\d)?)\s*(?:kilo|kg|किलो)" + END
)

VILLAGE_RE = re.compile(
    START + r"(?:gaon|village|गाँव|गांव)\s+([a-z\u0900-\u097f]+)"
)

# Explicit visit-type words only. The inferred kind is separate (meta.visit_kind),
# so an ordinary "7 mahine" note does not invent a visit_type field.
VISIT_TYPE_RE = re.compile(START + r"(anc|antenatal|postnatal|immunisation|immunization)" + END)

NAME_SPLIT_RE = re.compile(r"\b(?:ka|ki|ke)\b")
NAME_STOPWORDS = {"namaste", "hello", "aaj", "visit", "the", "is", "patient"}

NEXT_VISIT_DAYS_RE = re.compile(r"\b(\d{1,2})\s*din\s*baad\b")
NEXT_VISIT_WEEKS_RE = re.compile(r"\b(\d{1,2})\s*(?:hafte|hafta|week|weeks)\s*baad\b")
NEXT_VISIT_MONTHS_RE = re.compile(r"\b(\d{1,2})\s*(?:mahine|mahina|month|months)\s*baad\b")


@dataclass(frozen=True)
class FieldCandidate:
    """One extracted field."""

    name: str
    value: object
    span: tuple[int, int]
    match_type: MatchType = "strict"
    match_score: float = 1.0


@dataclass(frozen=True)
class Extraction:
    """Everything the extractor found in one transcript."""

    normalized: NormalizedText
    candidates: dict[str, FieldCandidate] = field(default_factory=dict)
    visit_kind: str = "general"


def _add(
    candidates: dict[str, FieldCandidate], candidate: FieldCandidate | None
) -> None:
    if candidate is not None and candidate.name not in candidates:
        candidates[candidate.name] = candidate


def _int_field(name: str, regex: re.Pattern[str], text: str) -> FieldCandidate | None:
    match = regex.search(text)
    if match is None:
        return None
    return FieldCandidate(
        name=name,
        value=int(match.group(1)),
        span=match.span(),
        match_type="strict",
    )


def _blood_pressure(text: str) -> FieldCandidate | None:
    match = BP_STRICT_RE.search(text)
    if match is not None:
        return FieldCandidate(
            name="bp",
            value={"sys": int(match.group(1)), "dia": int(match.group(2))},
            span=match.span(),
            match_type="strict",
        )
    match = BP_LOOSE_RE.search(text)
    if match is None:
        return None
    return FieldCandidate(
        name="bp",
        value={"sys": int(match.group(1)), "dia": int(match.group(2))},
        span=match.span(),
        match_type="loose",
    )


def _weight(text: str) -> FieldCandidate | None:
    match = WEIGHT_RE.search(text)
    if match is None:
        match = WEIGHT_KILO_RE.search(text)
        if match is None:
            return None
        return FieldCandidate(
            name="weight_kg",
            value=float(match.group(1)),
            span=match.span(),
            match_type="loose",
        )
    return FieldCandidate(
        name="weight_kg",
        value=float(match.group(1)),
        span=match.span(),
        match_type="strict",
    )


def _name(raw: str) -> FieldCandidate | None:
    """First plausible name near the start of the sentence.

    A token is only accepted when it fuzzily matches the local name list, so a
    greeting is not mistaken for a person. Names outside the demo list are not
    guessed; see the limitation in docs/ARCHITECTURE.md.
    """
    # Try the first few comma-separated segments. "Namaste, Sunita, saat mahine"
    # opens with a greeting, and the name lives in the second segment.
    segments = re.split(r"[,\u0964.;]", raw)
    for segment in segments[:3]:
        if not segment.strip():
            continue
        before_relation = NAME_SPLIT_RE.split(segment.lower(), maxsplit=1)[0]
        tokens = [token for token in re.split(r"\s+", before_relation.strip()) if token]
        for token in tokens[:3]:
            if token in NAME_STOPWORDS:
                continue
            result = lexicon.best_fuzzy(token, lexicon.names())
            if result is None:
                continue
            match, score = result
            start = raw.lower().find(token)
            span = (start, start + len(token)) if start >= 0 else (0, 0)
            return FieldCandidate(
                name="name",
                value=match,
                span=span,
                match_type="strict" if score >= 0.999 else "loose",
                match_score=score,
            )
    return None


def _village(text: str) -> FieldCandidate | None:
    match = VILLAGE_RE.search(text)
    if match is None:
        return None
    spoken = match.group(1)
    result = lexicon.best_fuzzy(spoken, lexicon.villages())
    if result is None:
        # The word after "gaon" is the village even if it is not in the demo list.
        # Keeping it with a zero score means it is read back rather than dropped.
        return FieldCandidate(
            name="village",
            value=spoken.capitalize(),
            span=match.span(1),
            match_type="loose",
            match_score=0.0,
        )
    village, score = result
    return FieldCandidate(
        name="village",
        value=village,
        span=match.span(1),
        match_type="strict" if score >= 0.999 else "loose",
        match_score=score,
    )


def _symptoms(text: str) -> FieldCandidate | None:
    found: list[tuple[int, str]] = []
    for code in lexicon.canonical_symptoms():
        match = re.search(r"(?<!\w)" + re.escape(code) + r"(?!\w)", text)
        if match is not None:
            found.append((match.start(), code))
    if not found:
        return None
    found.sort()
    codes = [code for _start, code in found]
    return FieldCandidate(
        name="symptoms",
        value=codes,
        span=(found[0][0], found[-1][0]),
        match_type="strict",
    )


def _next_visit(text: str, today: date) -> FieldCandidate | None:
    for regex, days_per_unit in (
        (NEXT_VISIT_DAYS_RE, 1),
        (NEXT_VISIT_WEEKS_RE, 7),
        (NEXT_VISIT_MONTHS_RE, 30),
    ):
        match = regex.search(text)
        if match is not None:
            when = today + timedelta(days=int(match.group(1)) * days_per_unit)
            return FieldCandidate(
                name="next_visit",
                value=when.isoformat(),
                span=match.span(),
                match_type="strict",
            )

    for phrase, days in (
        ("agle hafte", 7),
        ("agle hafta", 7),
        ("agle mahine", 30),
        ("agle mahina", 30),
        ("parson", 2),
        ("kal", 1),
    ):
        pattern = r"(?<!\w)" + re.escape(phrase) + r"(?!\w)"
        match = re.search(pattern, text)
        if match is not None:
            when = today + timedelta(days=days)
            return FieldCandidate(
                name="next_visit",
                value=when.isoformat(),
                span=match.span(),
                match_type="strict",
            )
    return None


def _visit_type(text: str) -> FieldCandidate | None:
    match = VISIT_TYPE_RE.search(text)
    if match is None:
        return None
    return FieldCandidate(
        name="visit_type",
        value=match.group(1),
        span=match.span(),
        match_type="strict",
    )


def extract(raw: str, today: date) -> Extraction:
    """Extract every field candidate from one transcript."""
    normalized = normalize(raw)
    text = normalized.text
    candidates: dict[str, FieldCandidate] = {}

    _add(candidates, _name(raw))
    _add(candidates, _village(text))
    _add(candidates, _visit_type(text))
    _add(candidates, _int_field("pregnancy_months", MONTHS_RE, text))
    _add(candidates, _int_field("pregnancy_weeks", WEEKS_RE, text))
    _add(candidates, _int_field("baby_age_days", BABY_DAYS_RE, text))
    _add(candidates, _blood_pressure(text))
    _add(candidates, _weight(text))
    _add(candidates, _symptoms(text))
    _add(candidates, _next_visit(text, today))

    return Extraction(
        normalized=normalized,
        candidates=candidates,
        visit_kind=lexicon.detect_visit_kind(text),
    )
