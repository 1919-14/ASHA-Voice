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

# Every way the field is named, in both scripts. Chrome's Hindi recogniser
# returns "बी पी" with a space as often as "बीपी".
BP_KEYWORDS = (
    r"(?:bp|b\s+p|bee\s+pee|blood\s+pressure|pressure|"
    r"बीपी|बी\s+पी|ब्लड\s+प्रेशर|प्रेशर|रक्तचाप)"
)
# With a keyword present the numbers may be joined by a normalised separator or
# simply spoken one after the other ("bp 120 80"), so this match is strict.
BP_STRICT_RE = re.compile(
    START + BP_KEYWORDS + END + r"\D{0,12}?(\d{2,3})\s*(?:/|\s)\s*(\d{2,3})" + END
)
# Without a keyword only the slash shape is kept: two bare numbers could be
# anything, and guessing there is the failure this product exists to prevent.
BP_LOOSE_RE = re.compile(START + r"(\d{2,3})\s*/\s*(\d{2,3})" + END)

WEIGHT_RE = re.compile(
    START + r"(?:weight|vajan|wajan|वजन)" + END + r"\D{0,10}?(\d{1,3}(?:\.\d)?)"
)
WEIGHT_KILO_RE = re.compile(
    START + r"(\d{1,3}(?:\.\d)?)\s*(?:kilo|kg|किलो)" + END
)

VILLAGE_WORD = r"([a-z\u0900-\u097f]+)"
VILLAGE_RE = re.compile(
    START + r"(?:gaon|village|गाँव|गांव)\s+" + VILLAGE_WORD
)
# "Kodariya me rehta hai" is how a village is named in a real note; the word
# "gaon" is usually left out. The same sentence in Devanagari is common too.
VILLAGE_RESIDE_RE = re.compile(
    START
    + VILLAGE_WORD
    + r"\s+(?:me|mein|main|में)\s+(?:rehta|rehti|rahta|rahti|रहता|रहती)\s+(?:hai|है)"
)
VILLAGE_GAON_SE_RE = re.compile(
    START + VILLAGE_WORD + r"\s+(?:gaon|village|गाँव|गांव)\s+(?:se|से)"
)
VILLAGE_SE_RE = re.compile(
    START + VILLAGE_WORD + r"\s+(?:se|से)\s+(?:aayi|aai|aaya|आई|आया)"
)
VILLAGE_REHNE_RE = re.compile(
    START
    + VILLAGE_WORD
    + r"\s+(?:ka|ki|का|की)\s+(?:rehne|रहने)\s+(?:wala|wali|वाला|वाली)"
)

# "Ram Kodariya me rehta hai": the person is named before the place. The shape is
# required in full, so "Kodariya me rehta hai" still names no patient.
RESIDENCE_NAME_RE = re.compile(
    r"^\s*([A-Za-z\u0900-\u097f]{2,})\s+"
    r"(?:(?:gaon|village|गाँव|गांव)\s+)?"
    r"([A-Za-z\u0900-\u097f]+)\s+"
    r"(?:me|mein|main|में)\s+(?:rehta|rehti|rahta|rahti|रहता|रहती)\s+(?:hai|है)"
)

VILLAGE_STOPWORDS = frozenset(
    {
        "me",
        "mein",
        "main",
        "में",
        "ka",
        "ki",
        "ke",
        "ko",
        "se",
        "ne",
        "aur",
        "और",
        "hai",
        "hain",
        "है",
        "rehta",
        "rehti",
        "rahta",
        "rahti",
        "रहता",
        "रहती",
        "gaon",
        "village",
        "गाँव",
        "गांव",
    }
)

# A month phrase belongs to the baby when the note is about the baby. Without this,
# "10 mahine ka bachcha" became a ten-month pregnancy with high confidence.
BABY_CONTEXT_RE = re.compile(
    START
    + r"(?:bachcha|bachche|bachchi|baby|beti|beta|बच्चा|बच्चे|बच्ची|बेटा|बेटी|शिशु|नवजात)"
    + END
)
PREGNANCY_CONTEXT_RE = re.compile(
    START + r"(?:garbh|garbhvati|pregnan\w*|गर्भ|गर्भवती|प्रेग्नेंट)" + END
)
YEARS_RE = re.compile(
    START + r"(\d{1,2})\s*(?:saal|sal|year|years|साल|वर्ष)" + END
)

# Explicit visit-type words only. The inferred kind is separate (meta.visit_kind),
# so an ordinary "7 mahine" note does not invent a visit_type field.
VISIT_TYPE_RE = re.compile(START + r"(anc|antenatal|postnatal|immunisation|immunization)" + END)

RELATION_WORDS = frozenset({"ka", "ki", "ke", "का", "की", "के"})
GREETINGS = frozenset({"namaste", "namaskar", "hello", "hi", "नमस्ते", "नमस्कार", "हैलो"})

# Function words and postpositions. None of these is ever a person's name, and
# fuzzy-matching one was the source of the "Meena" false positive.
NAME_STOPWORDS = frozenset(
    {
        "namaste",
        "namaskar",
        "hello",
        "hi",
        "नमस्ते",
        "नमस्कार",
        "हैलो",
        "aaj",
        "kal",
        "visit",
        "the",
        "is",
        "patient",
        "me",
        "mein",
        "main",
        "में",
        "ka",
        "ki",
        "ke",
        "का",
        "की",
        "के",
        "ko",
        "se",
        "ne",
        "aur",
        "और",
        "hai",
        "hain",
        "है",
        "rehta",
        "rehti",
        "rahta",
        "rahti",
        "रहता",
        "रहती",
        "gaon",
        "village",
        "गाँव",
        "गांव",
        "bachcha",
        "bachche",
        "बच्चा",
        "बच्चे",
        "weight",
        "vajan",
        "वजन",
        # Units: "10 mahine ka bachcha" once produced a patient named Mahine.
        "mahine",
        "mahina",
        "mah",
        "month",
        "months",
        "hafte",
        "hafta",
        "week",
        "weeks",
        "din",
        "day",
        "days",
        "saal",
        "sal",
        "year",
        "years",
        "kilo",
        "kg",
        "umr",
        "umar",
        "महीने",
        "महीना",
        "माह",
        "हफ्ते",
        "हफ्ता",
        "सप्ताह",
        "दिन",
        "साल",
        "वर्ष",
        "किलो",
        "उम्र",
        "बीपी",
        "प्रेशर",
        "pressure",
        "blood",
        "ब्लड",
        # Question words: "Namaste, kya haal hai" is a greeting, not a patient.
        "kya",
        "kaise",
        "haal",
        "hal",
        "kaun",
        "kab",
        "kahan",
        "kaha",
        "kyun",
        "theek",
        "sab",
        "क्या",
        "कैसे",
        "हाल",
        "कौन",
        "कब",
        "कहाँ",
        "ठीक",
        "सब",
    }
)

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
    # Set only when an optional LLM took part: 1.0 agreement, 0.0 disagreement or
    # model-only. None means "no model in this response", so the existing
    # alternative-transcript agreement is used instead.
    llm_agreement: float | None = None
    notes: tuple[str, ...] = ()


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


def _bp_candidate(match: re.Match[str], match_type: MatchType) -> FieldCandidate:
    """Build the BP candidate, putting a diastolic-first pair back the right way.

    Workers say "80/140" when they mean 140 over 80. Keeping it as spoken made the
    field invalid and red with no way forward, so the pair is swapped, scored as a
    loose match and always read back: the value is corrected out loud, never
    silently.
    """
    systolic, diastolic = int(match.group(1)), int(match.group(2))
    notes: tuple[str, ...] = ()
    if systolic < diastolic:
        systolic, diastolic = diastolic, systolic
        notes = ("bp_order_flipped",)
        match_type = "loose"
    return FieldCandidate(
        name="bp",
        value={"sys": systolic, "dia": diastolic},
        span=match.span(),
        match_type=match_type,
        notes=notes,
    )


def _blood_pressure(text: str) -> FieldCandidate | None:
    match = BP_STRICT_RE.search(text)
    if match is not None:
        return _bp_candidate(match, "strict")
    match = BP_LOOSE_RE.search(text)
    if match is None:
        return None
    return _bp_candidate(match, "loose")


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


def _display_name(token: str) -> str:
    """Capitalise a Latin name for display; leave Devanagari exactly as spoken."""
    return token.capitalize() if token.isascii() else token


def _name(raw: str, village: str | None = None) -> FieldCandidate | None:
    """The person the note is about, from the shape of the sentence.

    Three positions carry a name: before a relation word ("Ram ka BP"), after a
    greeting ("Namaste, Sunita"), and before a residence phrase ("Ram Kodariya me
    rehta hai" - the place is excluded, and the full shape is required, so
    "Kodariya me rehta hai" on its own names no patient).

    Names outside the demo list are kept when the position is unambiguous, with a
    score of zero so they are always read back. Fuzzy matching is restricted to
    tokens of four characters or more, and uses `ratio` for four and five, because
    a short token can otherwise match a name it does not resemble.

    Names outside the demo list are kept when the position is unambiguous, with a
    score of zero so they are always read back. Fuzzy matching is restricted to
    tokens of four characters or more, and uses `ratio` for four and five, because
    a short token can otherwise match a name it does not resemble.
    """
    segments = re.split(r"[,\u0964.;]", raw)
    strong: list[str] = []
    # (token, may be an unknown name). A whole segment before a comma is a name
    # slot; the first token of a longer sentence is only a slot for a known name.
    weak: list[tuple[str, bool]] = []
    greeted = False

    for index, segment in enumerate(segments[:3]):
        words = re.findall(r"[A-Za-z\u0900-\u097f]+", segment)
        if not words:
            continue
        lowered = [word.lower() for word in words]

        # A greeting can end its own segment ("Namaste, Sunita, ..."), in which
        # case the name is the first word of the next one.
        if greeted:
            strong.append(words[0])
            greeted = False

        if lowered[0] in GREETINGS:
            if len(words) > 1:
                strong.append(words[1])
            else:
                greeted = True

        for position, word in enumerate(lowered[1:], start=1):
            if word not in RELATION_WORDS:
                continue
            # "Badnagar ka rehne wala" is a village phrase, not "person named
            # Badnagar". The residence pattern owns this shape.
            following = lowered[position + 1] if position + 1 < len(lowered) else ""
            if following in ("rehne", "रहने"):
                continue
            strong.append(words[position - 1])

        if index == 0:
            weak.append((words[0], len(words) == 1))
            residence = RESIDENCE_NAME_RE.match(segment)
            if residence is not None:
                token = residence.group(1)
                place_words = set(village.casefold().split()) if village else set()
                known_places = {place.casefold() for place in lexicon.villages()}
                # "Rampur khurd me rehta hai" is a two-word village, not "Rampur"
                # and "Khurd"; a token that is itself a known village is the place.
                if token.casefold() not in place_words | known_places:
                    strong.append(token)

    candidates = [(token, True, True) for token in strong] + [
        (token, False, allow_unknown) for token, allow_unknown in weak
    ]

    for token, is_strong, allow_unknown in candidates:
        if token.lower() in NAME_STOPWORDS or token.lower() in GREETINGS:
            continue
        if any(character.isdigit() for character in token):
            continue

        result = lexicon.best_name(token)
        if result is not None:
            match, score = result
            start = raw.lower().find(match.lower())
            span = (start, start + len(match)) if start >= 0 else (0, 0)
            return FieldCandidate(
                name="name",
                value=match,
                span=span,
                match_type="strict" if score >= 0.999 else "loose",
                match_score=score,
            )

        if not (is_strong or allow_unknown):
            continue
        start = raw.lower().find(token.lower())
        span = (start, start + len(token)) if start >= 0 else (0, 0)
        return FieldCandidate(
            name="name",
            value=_display_name(token),
            span=span,
            match_type="loose",
            match_score=0.0,
        )
    return None


def _village(text: str) -> FieldCandidate | None:
    """The place named by any of the ways a village is mentioned.

    "gaon X" is the explicit form; "X me rehta hai", "X gaon se" and "X ka rehne
    wala" are how it is actually said. An unknown place is kept with a zero score
    so it is read back rather than dropped.
    """
    match = None
    spoken = ""
    # "gaon se" would match the generic pattern with "se" as the place, so the
    # more specific shapes run first and a stopword match is not the end.
    for regex in (
        VILLAGE_GAON_SE_RE,
        VILLAGE_RESIDE_RE,
        VILLAGE_SE_RE,
        VILLAGE_REHNE_RE,
        VILLAGE_RE,
    ):
        found = regex.search(text)
        if found is None:
            continue
        candidate = found.group(1)
        if candidate.lower() in VILLAGE_STOPWORDS or any(ch.isdigit() for ch in candidate):
            continue
        match, spoken = found, candidate
        break
    if match is None:
        return None

    result = lexicon.best_fuzzy(spoken, lexicon.villages())
    if result is None:
        return FieldCandidate(
            name="village",
            value=_display_name(spoken),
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

    village = _village(text)
    village_value = str(village.value) if village is not None else None
    _add(candidates, _name(raw, village_value))
    _add(candidates, village)
    _add(candidates, _visit_type(text))
    baby_context = BABY_CONTEXT_RE.search(text) is not None
    pregnancy_context = PREGNANCY_CONTEXT_RE.search(text) is not None

    months = _int_field("pregnancy_months", MONTHS_RE, text)
    if months is not None and baby_context and not pregnancy_context:
        _add(
            candidates,
            FieldCandidate(
                name="baby_age_days",
                value=int(months.value) * 30,  # type: ignore[arg-type]
                span=months.span,
                match_type="loose",
                match_score=0.6,
                notes=("baby_context_months",),
            ),
        )
    else:
        _add(candidates, months)

    years = _int_field("baby_age_days", YEARS_RE, text)
    if years is not None and baby_context and not pregnancy_context:
        years = FieldCandidate(
            name="baby_age_days",
            value=int(years.value) * 365,  # type: ignore[arg-type]
            span=years.span,
            match_type="loose",
            match_score=0.6,
            notes=("baby_context_years",),
        )
    if years is not None and baby_context and not pregnancy_context:
        _add(candidates, years)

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
