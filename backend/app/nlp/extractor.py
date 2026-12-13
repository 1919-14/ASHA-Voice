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

from app.nlp import honorifics, lexicon, measurements
from app.nlp.normalizer import NormalizedText, normalize
from app.nlp.patterns import END, START
from app.nlp.phonetic import phonetic_key, transliterate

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
# Chrome writes "150 बटा 100" as "150 baata 100", and sometimes joins it as
# "150baata100". All of the spoken and written separators are accepted.
BP_SEPARATORS = r"(?:/|by|over|baata|bata|बटा|बाटा|\s)"
BP_STRICT_RE = re.compile(
    START
    + BP_KEYWORDS
    + END
    + r"\D{0,12}?(\d{2,3})\s*"
    + BP_SEPARATORS
    + r"\s*(\d{2,3})"
    + END
)
# Without a keyword only the slash shape is kept: two bare numbers could be
# anything, and guessing there is the failure this product exists to prevent.
# A bare pair is a BP, but not the middle of a date: "20/12/2026" is a date.
BP_LOOSE_RE = re.compile(
    START + r"(?<![\d/])(\d{2,3})\s*/\s*(\d{2,3})(?!/\d)" + END
)

WEIGHT_RE = re.compile(
    START + r"(?:weight|vajan|wajan|वजन)" + END + r"\D{0,10}?(\d{1,3}(?:\.\d)?)"
)
SUGAR_RE = re.compile(
    START
    + r"(?:sugar|shugar|blood\s+sugar|sugar\s+level|शुगर|ब्लड\s+शुगर|खून\s+में\s+शुगर)"
    + END
    + r"\D{0,12}?(\d{2,3})"
)
# The same "named then value" shape as weight; a bare number near "sugar" is enough.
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
        # Field labels and units must never become a person's name just because
        # they appear near the start of a note.
        "phone", "mobile", "hb", "haemoglobin", "hemoglobin", "lmp", "ifa",
        "tt", "anc", "tola", "mohalla", "basti", "colony",
        "wajan", "breathing", "respiratory", "cord", "naabhi",
        "breastfeeding", "vaccine", "vaccines", "referred", "sugar",
        "saans", "bukhar", "swelling", "sujan", "chakkar", "ulti", "khoon",
        "bleeding", "fever", "cough", "khansi", "khasi", "doodh",
        # Medicines and supplies are never a person, even before "ki"/"ka":
        # "iron ki goli leti hoon" used to name the patient Iron.
        "iron", "calcium", "tablet", "tablets", "goli", "dawa", "dawai",
        "medicine", "medicines", "injection", "syrup", "capsule",
        "आयरन", "कैल्शियम", "गोली", "दवा", "दवाई", "दवाइयाँ",
        "हेमोग्लोबिन", "हीमोग्लोबिन", "बुखार", "खांसी",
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
        "bp",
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
        "phir",
        "fir",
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
        "फिर",
    }
)

# "4 din baad" and the English "in 4 days" / "after 2 weeks" are the same plan.
# Each pattern exposes the count as group "n" (or "n_in" for the English order).
NEXT_VISIT_DAYS_RE = re.compile(
    r"\b(?P<n>\d{1,2})\s*(?:din|days?)\s*(?:baad|बाद|later)\b"
    r"|\b(?:in|after)\s+(?P<n_in>\d{1,2})\s*(?:days?)\b"
)
NEXT_VISIT_WEEKS_RE = re.compile(
    r"\b(?P<n>\d{1,2})\s*(?:hafte|hafta|week|weeks)\s*(?:baad|बाद|later)\b"
    r"|\b(?:in|after)\s+(?P<n_in>\d{1,2})\s*(?:weeks?)\b"
)
NEXT_VISIT_MONTHS_RE = re.compile(
    r"\b(?P<n>\d{1,2})\s*(?:mahine|mahina|month|months)\s*(?:baad|बाद|later)\b"
    r"|\b(?:in|after)\s+(?P<n_in>\d{1,2})\s*(?:months?)\b"
)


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
    # Set when the note names the patient only by relation ("Ramesh ki wife").
    kin_reference: dict[str, str | None] | None = None
    # Conditions the note says are over; the client drops them from the profile.
    resolved_conditions: tuple[str, ...] = ()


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


def _blood_sugar(text: str) -> FieldCandidate | None:
    match = SUGAR_RE.search(text)
    if match is None:
        return None
    return FieldCandidate(
        name="blood_sugar",
        value=int(match.group(1)),
        span=match.span(),
        match_type="strict",
    )


# Every condition the note can state, as the surface forms people actually use.
# One table so the rules and the GLiNER canonicaliser cannot drift apart. A code
# here is a report of what the patient said, never a diagnosis.
CONDITION_PATTERNS: dict[str, str] = {
    "diabetes": r"(?:sugar|shugar|diabetes|madhumeh|diabeetis|शुगर|मधुमेह)",
    "hypertension": r"(?:bp|b\s+p|blood\s+pressure|pressure|hypertension|बीपी|रक्तचाप)",
    "thyroid": r"(?:thyroid|थायरॉइड|थायराइड)",
    "stroke": r"(?:stroke|paralysis|lakwa|लकवा|स्ट्रोक)",
    "heart_attack": r"(?:heart\s+attack|dil\s+ka\s+daura|हार्ट\s+अटैक|दिल\s+का\s+दौरा)",
    "heart_disease": (
        r"(?:heart\s+(?:disease|desease|problem)"
        r"|dil\s+ki\s+bima?ari|दिल\s+की\s+बीमारी|हृदय\s+रोग)"
    ),
    "malaria": r"(?:malaria|malariya|मलेरिया)",
    "typhoid": r"(?:typhoid|टाइफाइड)",
    "tuberculosis": r"(?:\btb\b|tuberculosis|क्षय\s*रोग|टीबी)",
    "asthma": r"(?:asthma|dama|दमा|अस्थमा)",
    "epilepsy": r"(?:epilepsy|mirgi|मिर्गी)",
    # The normaliser rewrites "khoon" to "bleeding", so both forms are matched.
    "anemia": r"(?:anemia|anaemia|(?:khoon|bleeding)\s+ki\s+kami|खून\s+की\s+कमी)",
    "ckd": r"(?:\bckd\b|kidney|गुर्दा|किडनी)",
    "arthritis": r"(?:arthritis|gathiya|गठिया)",
    "cancer": r"(?:cancer|कैंसर)",
}


# Explicit "no longer has it" phrases. "Sugar control me hai" is NOT a cure: a
# controlled diabetic still has diabetes and still needs the reading.
CURE_PATTERN = (
    r"(?:theek|thik)\s+(?:ho\s+)?gay[ai]"
    r"|cured|khatam\s*(?:ho\s*)?gay[ai]?|ab\s+nahi\s+hai"
    r"|ठीक\s*(?:हो\s*)?(?:गय[ीा]|गई)|अब\s+नहीं\s+है"
)


def _cured_conditions(text: str) -> tuple[str, ...]:
    """Conditions the note says are over, so the profile can drop them."""
    cured: list[str] = []
    for code, pattern in CONDITION_PATTERNS.items():
        clause = re.search(
            pattern + r"[^.।]{0,40}?(?:" + CURE_PATTERN + r")",
            text,
            flags=re.IGNORECASE,
        )
        if clause is not None:
            cured.append(code)
    return tuple(sorted(cured))


# Conditions whose spoken number is a reading of that same condition. Only these
# are suppressed by a following value: "sugar 250" is the diabetes reading, but
# "mujhe thyroid hai 12.5" is a thyroid patient with a value, not a reading shape.
CONDITION_READINGS = frozenset({"diabetes", "hypertension"})


# "mujhe malaria nahi hai" states the absence of a condition. The cure phrases are
# about a condition that was there and is gone; this is one that was never claimed.
NEGATED_AFTER_RE = re.compile(
    r"\s*(?:nahi|nahin|नहीं)\s*(?:hai|hain|है|हैं)?(?:\s|$|[,.;।])",
    re.IGNORECASE,
)


def negated_conditions(text: str) -> frozenset[str]:
    """Conditions the note denies everywhere it mentions them.

    Used to keep a semantic proposal from re-adding "malaria" to a note that
    says "mujhe malaria nahi hai": the Space reads spans, not negation.
    """
    denied: list[str] = []
    for code, pattern in CONDITION_PATTERNS.items():
        mentions = list(re.finditer(pattern, text, flags=re.IGNORECASE))
        if mentions and all(
            NEGATED_AFTER_RE.match(text[mention.end() :]) for mention in mentions
        ):
            denied.append(code)
    return frozenset(denied)


def _stated_condition(code: str, pattern: str, text: str) -> bool:
    """One mention that is not negated and is not that condition's own reading."""
    for match in re.finditer(pattern, text, flags=re.IGNORECASE):
        tail = text[match.end() :]
        if NEGATED_AFTER_RE.match(tail):
            continue
        # "bp is 120/80", "sugar was 98": a copula may sit between the word and
        # its value. Without this, a normal reading was reported as hypertension.
        if code in CONDITION_READINGS and re.match(
            r"\s*(?:(?:hai|hain|tha|thi|is|was|were|are|है|था|थी)\s*)?\d", tail
        ):
            continue
        return True
    return False


def _conditions(text: str) -> FieldCandidate | None:
    """Conditions the patient is said to have, not the values measured for them.

    A sugar or BP word followed by a number is a reading ("sugar 250", "bp
    180/100") and those conditions keep their own measurement field, so the word is
    not also reported as a condition. Every other condition survives a following
    number: a thyroid patient saying "thyroid hai 12.5" still has thyroid disease.
    """
    cured = set(_cured_conditions(text))
    found: list[str] = []
    for code, pattern in CONDITION_PATTERNS.items():
        if code in cured:
            continue
        # One mention without a value is enough: "unhe sugar aur bp hai" counts
        # even when the next sentence says "unki sugar 250 hai".
        if _stated_condition(code, pattern, text):
            found.append(code)
    if not found:
        return None
    return FieldCandidate(
        name="conditions",
        value=sorted(found),
        span=(0, len(text)),
        match_type="strict",
    )


# Procedures the note can state. A code is what the patient said happened, with no
# judgement about whether it helped.
PROCEDURE_PATTERNS: dict[str, str] = {
    "angioplasty": r"(?:angioplasty|enjio\s*plasty|एंजियोप्लास्टी)",
    "bypass": r"(?:bypass|बाईपास)",
    "stent": r"(?:stent|स्टेंट)",
    "dialysis": r"(?:dialysis|डायलिसिस)",
    "cesarean": r"(?:c[\s-]?section|cesarean|सिजेरियन)",
    "hysterectomy": r"(?:hysterectomy|हिस्टेरेक्टॉमी)",
    "transplant": r"(?:transplant|ट्रांसप्लांट)",
    "surgery": r"(?:operation|surgery|ऑपरेशन|सर्जरी)",
}

# Medicines a patient says she takes. Named drugs only: "dawa chal rahi hai" with no
# name is too vague to store as a medication, so it stays in the transcript alone.
MEDICATION_PATTERNS: dict[str, str] = {
    "metformin": r"(?:metformin|मेटफॉर्मिन)",
    "insulin": r"(?:insulin|इंसुलिन)",
    "amlodipine": r"(?:amlodipine|एम्लोडिपिन)",
    "atenolol": r"(?:atenolol|एटेनोलोल)",
    "levothyroxine": r"(?:levothyroxine|thyroxine|थायरॉक्सिन)",
    "iron_folic": (
        r"(?:\bifa\b|iron\s*(?:ki|ke)?\s*(?:tablet|tablets|goli|dawa)?|"
        r"आयरन)"
    ),
    "calcium": r"(?:calcium|कैल्शियम)",
    "aspirin": r"(?:aspirin|एस्पिरिन)",
    "statin": r"(?:statin|atorvastatin|स्टैटिन)",
}


def _history_list(
    name: str, text: str, patterns: dict[str, str]
) -> FieldCandidate | None:
    """Sorted codes for a list-valued history field, or nothing said."""
    found = [
        code
        for code, pattern in patterns.items()
        if re.search(pattern, text, flags=re.IGNORECASE)
    ]
    if not found:
        return None
    return FieldCandidate(
        name=name,
        value=sorted(found),
        span=(0, len(text)),
        match_type="strict",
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


def _display_name(token: str) -> str:
    """Capitalise a Latin name for display; leave Devanagari exactly as spoken."""
    if token.isascii():
        return " ".join(part.capitalize() for part in token.split())
    return token


TOKEN_RE = re.compile(r"[A-Za-zऀ-ॿ]+")
# "X ke ghar", "X ji ke yahan": the person visited, not a household head.
RESIDENCE_ANCHORS = frozenset({"ghar", "ghare", "yahan", "yaha", "घर", "यहाँ", "यहां"})
# Object and dative markers. "Rukhsana bano ko BP 150/100" names the patient before
# "ko"; the object form is common when a note starts with the person.
OBJECT_MARKERS = frozenset({"ko", "se", "ne", "को", "से", "ने"})
NAME_MARKERS = RELATION_WORDS | OBJECT_MARKERS
# A note often opens with a time word: "aaj sunita ko bukhar hai".
LEADING_FILLERS = frozenset(
    {
        "aaj", "kal", "phir", "fir", "to", "ab", "abhi", "se",
        "haan", "han", "ha", "achha", "accha", "hmm", "arre", "are", "ok", "okay",
        "आज", "कल", "फिर", "तो", "अब", "हाँ", "हां", "अच्छा",
    }
)
# The patient is named early in a note; later relation words belong to a date or
# a dose and must not become a name.
NAME_WINDOW = 14


@dataclass(frozen=True)
class NameGuess:
    """The patient's name, or why the note does not give one."""

    candidate: FieldCandidate | None = None
    kin_reference: dict[str, str | None] | None = None
    # Conditions the note says are over; the client drops them from the profile.
    resolved_conditions: tuple[str, ...] = ()


def _tokens(raw: str) -> list[tuple[str, int]]:
    return [(match.group(0), match.start()) for match in TOKEN_RE.finditer(raw)]


def _known_names() -> frozenset[str]:
    return frozenset(name.lower() for name in lexicon.names())


def _is_nameable(word: str) -> bool:
    lowered = word.lower()
    # "Rani" is both a demo name and a surname suffix; the name list wins.
    if lowered in _known_names():
        return True
    return not (
        lowered in NAME_STOPWORDS
        or lowered in GREETINGS
        or honorifics.is_address_word(lowered)
        or any(character.isdigit() for character in word)
    )


def _walk_back(tokens: list[tuple[str, int]], index: int) -> int | None:
    """Nearest token before `index` that can be a name, skipping titles.

    This is the whole FIX-1 bug: taking the word immediately before "ke" returned
    "ji", "devi" and "bhai" as patient names.
    """
    position = index - 1
    while position >= 0 and honorifics.is_title(tokens[position][0]):
        position -= 1
    if position < 0:
        return None

    # "Sunita Devi" must resolve to Sunita, not Devi. A suffix is skipped only when
    # a real name sits in front of it, because "Rani" is a name as well as a suffix.
    if honorifics.is_surname_suffix(tokens[position][0]):
        previous = position - 1
        while previous >= 0 and honorifics.is_title(tokens[previous][0]):
            previous -= 1
        previous_word = tokens[previous][0].lower() if previous >= 0 else ""
        if previous >= 0 and _is_nameable(previous_word) and (
            not honorifics.is_surname_suffix(previous_word)
            or previous_word in _known_names()
        ):
            position = previous

    if not _is_nameable(tokens[position][0]):
        return None
    return position


def _latin_suffix(part: str) -> str:
    """A Devanagari surname suffix as a Latin word ("देवी" -> "Devi")."""
    latin = transliterate(part)
    for long_vowel, short_vowel in (("ii", "i"), ("aa", "a"), ("uu", "u")):
        latin = latin.replace(long_vowel, short_vowel)
    return latin.capitalize()


def _named_parts(tokens: list[tuple[str, int]], core: int) -> tuple[str, int]:
    """Display name and offset, keeping a surname suffix and dropping titles."""
    start = core
    if honorifics.is_surname_suffix(tokens[core][0]) and core > 0:
        previous = tokens[core - 1][0]
        if _is_nameable(previous) and not honorifics.is_surname_suffix(previous):
            start = core - 1
    parts = [tokens[start][0]]
    index = start + 1
    while index < len(tokens) and honorifics.is_surname_suffix(tokens[index][0]):
        parts.append(tokens[index][0])
        index += 1

    # A resolved name is Latin, so a Devanagari suffix next to it would render as
    # "Sunita देवी". Transliterate only the suffix in that case.
    if parts[0].isascii():
        parts = [parts[0], *(transliterate(part) for part in parts[1:])]
    return " ".join(parts), tokens[start][1]


def _candidate_for(display: str, offset: int, *, loose: bool) -> FieldCandidate:
    """A name candidate; an unknown name keeps a zero score so it is read back."""
    parts = display.split()
    result = lexicon.best_name(parts[0])
    # A score at the bare fuzzy threshold invents a person: "rukhsana" scored 0.80
    # against "Sapna" and the record named a patient who was never mentioned. Near
    # misses are kept as spoken instead, with a zero score, so they are read back.
    if result is not None and result[1] < 0.9:
        result = None
    if result is not None:
        match, score = result
        tail = parts[1:]
        if match.isascii():
            # "देवी" transliterates to "devii"; long vowels read badly in a name.
            tail = [
                _latin_suffix(part) if not part.isascii() else part for part in tail
            ]
        value = match if not tail else " ".join([match, *tail])
        return FieldCandidate(
            name="name",
            value=value,
            span=(offset, offset + len(display)),
            match_type="loose" if loose or score < 0.999 else "strict",
            match_score=score,
        )
    return FieldCandidate(
        name="name",
        value=_display_name(display),
        span=(offset, offset + len(display)),
        match_type="loose",
        match_score=0.0,
    )


def _kin_reference(
    tokens: list[tuple[str, int]], lowered: list[str]
) -> dict[str, str | None] | None:
    """"ramesh bhai ki wife" names the patient indirectly, so no name.

    Returning Ramesh here was the second reproduced failure: the record named the
    household head as the patient.
    """
    for index, word in enumerate(lowered):
        if word not in RELATION_WORDS or index + 1 >= len(lowered):
            continue
        role = honorifics.kin_role(lowered[index + 1])
        if role is None:
            continue
        head_index = _walk_back(tokens, index)
        if head_index is None:
            continue
        display, _offset = _named_parts(tokens, head_index)
        head = _candidate_for(display, tokens[head_index][1], loose=True)
        return {"head": str(head.value), "relation": role}

    # "mere pati ka BP": a possessive plus a kin word, with no head name to give.
    for index, word in enumerate(lowered):
        role = honorifics.kin_role(word)
        if role is None or index == 0:
            continue
        if not honorifics.is_pronoun(lowered[index - 1]):
            continue
        if index + 1 >= len(lowered) or lowered[index + 1] not in NAME_MARKERS:
            continue
        return {"head": None, "relation": role}
    return None


# A self-introduction: the lead word must sit immediately before "naam", so
# "mere pati ka naam Ramesh hai" names the husband, not the patient.
SELF_INTRO_LEADS = frozenset({"mera", "hamara", "my", "मेरा", "हमारा"})
# "my name is Sunita" puts a bridge word between "name" and the name.
SELF_INTRO_BRIDGE = frozenset({"is"})
# A filler where the name should be means no name was given: "mera naam hai".
SELF_INTRO_FILLERS = frozenset({"hai", "hain", "है", "हैं"})
# "mera naam kya hai" asks a question; a question word is never a name.
NAME_QUESTIONS = frozenset({"kya", "kaun", "kaisi", "क्या", "कौन"})


def _self_introduction(
    tokens: list[tuple[str, int]], lowered: list[str]
) -> FieldCandidate | None:
    """The patient's own "mera naam X hai" shape, if the note has one."""
    for index in range(1, len(lowered)):
        if lowered[index] not in ("naam", "name", "नाम"):
            continue
        if lowered[index - 1] not in SELF_INTRO_LEADS:
            continue
        position = index + 1
        if position < len(lowered) and lowered[position] in SELF_INTRO_BRIDGE:
            position += 1
        while position < len(lowered) and honorifics.is_title(lowered[position]):
            position += 1
        if position >= len(lowered):
            continue
        word = lowered[position]
        if word in SELF_INTRO_FILLERS or word in NAME_QUESTIONS:
            continue
        if not _is_nameable(tokens[position][0]):
            continue
        display, offset = _named_parts(tokens, position)
        return _candidate_for(display, offset, loose=False)
    return None


def _person(raw: str, village: str | None = None) -> NameGuess:
    """The patient, from the shape of the note.

    Order matters: a kinship phrase is answered first, because "Ramesh ki wife ka
    BP" would otherwise return Ramesh. Then the visit-context shapes ("X ji ke
    ghar"), then a name before a relation word, after a greeting, or before a
    residence phrase.

    Titles are never a name and surname suffixes stay part of it; a token that is
    only an address word walks back to the real name.
    """
    tokens = _tokens(raw)
    if not tokens:
        return NameGuess()
    lowered = [word.lower() for word, _start in tokens]

    # Skip an opening time word so "aaj sunita ko bukhar" still names Sunita.
    start = 0
    while start < len(tokens) and lowered[start] in LEADING_FILLERS:
        start += 1
    if start >= len(tokens):
        start = 0

    kin = _kin_reference(tokens, lowered)
    if kin is not None:
        return NameGuess(kin_reference=kin)

    # "hum sunita ji ke ghar pe hai", "sunita ke ghar aaye hain", "X ke yahan".
    for index, word in enumerate(lowered[:NAME_WINDOW]):
        if word not in RESIDENCE_ANCHORS:
            continue
        if index == 0 or lowered[index - 1] not in RELATION_WORDS:
            continue
        core = _walk_back(tokens, index - 1)
        if core is None:
            continue
        display, offset = _named_parts(tokens, core)
        return NameGuess(candidate=_candidate_for(display, offset, loose=True))

    # "mera naam sunita hai", "my name is Sunita": the speaker names herself.
    # Read before the greeting branch, so "namaste, mera naam sunita hai" does not
    # take the pronoun "mera" as the patient.
    introduction = _self_introduction(tokens, lowered)
    if introduction is not None:
        return NameGuess(candidate=introduction)

    # A greeting can open the note: "Namaste, Sunita".
    if lowered[0] in GREETINGS:
        position = 1
        while position < len(lowered) and honorifics.is_title(lowered[position]):
            position += 1
        if position < len(lowered) and _is_nameable(lowered[position]):
            display, offset = _named_parts(tokens, position)
            return NameGuess(candidate=_candidate_for(display, offset, loose=False))

    # "Sunita ka BP", "Sunita devi ji ka BP", "Rukhsana bano ko BP ...".
    for index, word in enumerate(lowered[1:NAME_WINDOW], start=1):
        if word not in NAME_MARKERS:
            continue
        following = lowered[index + 1] if index + 1 < len(lowered) else ""
        if following in ("rehne", "रहने"):
            continue
        core = _walk_back(tokens, index)
        if core is None:
            continue
        # An object marker only names the patient when the note opens with her.
        if word in OBJECT_MARKERS and core != start:
            continue
        display, offset = _named_parts(tokens, core)
        return NameGuess(candidate=_candidate_for(display, offset, loose=False))

    # "Ram Kodariya me rehta hai": the person is named before the place.
    residence = RESIDENCE_NAME_RE.search(raw)
    if residence is not None:
        token = residence.group(1)
        place_words = set(village.casefold().split()) if village else set()
        known_places = {place.casefold() for place in lexicon.villages()}
        if token.casefold() not in place_words | known_places and _is_nameable(token):
            return NameGuess(
                candidate=_candidate_for(token, residence.start(1), loose=False)
            )

    # A trailing segment that is only a name: "BP 120 by 80, Sunita ji".
    cut = max(raw.rfind(","), raw.rfind(";"))
    if cut != -1:
        tail = _tokens(raw[cut + 1 :])
        tail_names = [item for item in tail if not honorifics.is_title(item[0])]
        if len(tail_names) == 1 and _is_nameable(tail_names[0][0]):
            word, offset = tail_names[0]
            display, display_offset = _named_parts(tail, tail.index(tail_names[0]))
            return NameGuess(
                candidate=_candidate_for(
                    display, cut + 1 + display_offset, loose=False
                )
            )

    # The whole first segment can be just a name: "Sunita".
    first_segment = re.split(r"[,।.;]", raw)[0]
    first_tokens = [
        item for item in _tokens(first_segment) if item[0].lower() not in LEADING_FILLERS
    ]
    if len(first_tokens) == 1 and _is_nameable(first_tokens[0][0]):
        display, offset = _named_parts(first_tokens, 0)
        return NameGuess(candidate=_candidate_for(display, offset, loose=False))

    # A known name as the opening word of a longer note ("Kavita ko bukhar hai").
    first = tokens[start]
    known_places = {place.casefold() for place in lexicon.villages()}
    if _is_nameable(first[0]) and first[0].casefold() not in known_places:
        result = lexicon.best_name(first[0])
        if result is not None and result[1] >= 0.9:
            return NameGuess(
                candidate=_candidate_for(first[0], first[1], loose=result[1] < 0.999)
            )

    return NameGuess()


def person_name(raw: str) -> str | None:
    """The patient's name as one transcript states it, or None.

    Exposed for the two-engine name check: the browser recogniser and Whisper each
    read the same clip, and only the name they heard is compared. Unknown names are
    returned as spoken, so the two spellings can be shown side by side.
    """
    if not raw.strip():
        return None
    guess = _person(raw)
    if guess.candidate is None:
        return None
    value = str(guess.candidate.value).strip()
    return value or None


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
        # A bare village name after a comma is common: "BP 150/100, Rampur".
        # Only an exact match of a known village is accepted here, so a stray
        # word cannot become a place.
        by_key = {phonetic_key(place): place for place in lexicon.villages()}
        for word, offset in _tokens(text):
            known = {place.lower(): place for place in lexicon.villages()}
            key_match = by_key.get(phonetic_key(word))
            if key_match is not None:
                return FieldCandidate(
                    name="village",
                    value=key_match,
                    span=(offset, offset + len(word)),
                    match_type="loose",
                    match_score=0.95,
                )
            if word.lower() in known:
                return FieldCandidate(
                    name="village",
                    value=known[word.lower()],
                    span=(offset, offset + len(word)),
                    match_type="strict",
                )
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
            count = match.group("n") or match.group("n_in")
            when = today + timedelta(days=int(count) * days_per_unit)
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


MONTH_NAMES = {
    "jan": 1, "january": 1, "जनवरी": 1,
    "feb": 2, "february": 2, "फरवरी": 2,
    "mar": 3, "march": 3, "मार्च": 3,
    "apr": 4, "april": 4, "अप्रैल": 4,
    "may": 5, "मई": 5,
    "jun": 6, "june": 6, "जून": 6,
    "jul": 7, "july": 7, "जुलाई": 7,
    "aug": 8, "august": 8, "अगस्त": 8,
    "sep": 9, "sept": 9, "september": 9, "सितंबर": 9,
    "oct": 10, "october": 10, "अक्टूबर": 10,
    "nov": 11, "november": 11, "नवंबर": 11,
    "dec": 12, "december": 12, "दिसंबर": 12,
}
_DATE_TEXT_RE = re.compile(
    r"\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(" + "|".join(MONTH_NAMES) + r")\b"
)
_DATE_NUM_RE = re.compile(r"\b(\d{1,2})\s*/\s*(\d{1,2})(?:\s*/\s*(\d{2,4}))?\b")


def _safe_date(day: int, month: int, year: int | None, today: date) -> date | None:
    if year is None:
        year = today.year
    if year < 100:
        year += 2000
    try:
        found = date(year, month, day)
    except ValueError:
        return None
    # LMP is historical: a date later than today belongs to the previous year,
    # and a date more than ~11 months old is not a current pregnancy anchor.
    if found > today:
        try:
            found = date(year - 1, month, day)
        except ValueError:
            return None
    if found > today or (today - found).days > 340:
        return None
    return found


def _lmp_date(text: str, today: date) -> FieldCandidate | None:
    match = _DATE_TEXT_RE.search(text)
    if match is not None:
        found = _safe_date(int(match.group(1)), MONTH_NAMES[match.group(2)], None, today)
        if found is not None:
            return FieldCandidate(
                name="lmp_date",
                value=found.isoformat(),
                span=match.span(),
                match_type="strict",
            )
    match = _DATE_NUM_RE.search(text)
    if match is None:
        return None
    first, second = int(match.group(1)), int(match.group(2))
    year = int(match.group(3)) if match.group(3) else None
    day, month = first, second
    if first > 12 and second <= 12:
        day, month = first, second
    elif second > 12 and first <= 12:
        day, month = second, first
    found = _safe_date(day, month, year, today)
    if found is None:
        return None
    return FieldCandidate(
        name="lmp_date",
        value=found.isoformat(),
        span=match.span(),
        match_type="strict" if "lmp" in text or "period" in text else "loose",
    )


def _tola(text: str) -> FieldCandidate | None:
    match = re.search(
        r"(?:tola|mohalla|basti|colony|para)\s+([a-z\u0900-\u097f]{2,})",
        text,
    )
    if match is None:
        match = re.search(
            r"([a-z\u0900-\u097f]{2,})\s+(?:tola|mohalla|basti|colony|para)\b",
            text,
        )
    if match is None:
        return None
    return FieldCandidate(
        name="tola_address",
        value=match.group(1).capitalize(),
        span=match.span(1),
        match_type="strict",
    )


def _phone(text: str) -> FieldCandidate | None:
    match = re.search(r"(?<!\d)([6-9]\d{9})(?!\d)", text)
    if match is None:
        return None
    return FieldCandidate(
        name="phone",
        value=match.group(1),
        span=match.span(1),
        match_type="strict",
    )


def _cord(text: str) -> FieldCandidate | None:
    match = re.search(
        r"(?:cord|naabhi|nabhi|नाभि)\s*(?:me|se|par|में|से)?\s*"
        r"(pus|red|redness|lal|normal|सूजन|लाल|पस)",
        text,
    )
    if match is None:
        return None
    raw = match.group(1)
    value = {"pus": "pus", "पस": "pus", "red": "redness", "redness": "redness",
             "lal": "redness", "लाल": "redness", "सूजन": "redness",
             "normal": "normal"}.get(raw, raw)
    return FieldCandidate(
        name="cord_condition", value=value, span=match.span(1), match_type="strict"
    )


def _breastfeeding(text: str) -> FieldCandidate | None:
    if re.search(r"(?:doodh\s+nahi|not\s+feeding|स्तनपान\s+नहीं)", text):
        value = "no"
    elif re.search(r"(?:breastfeeding|doodh\s+(?:pila|pee|pi)\w*|स्तनपान)", text):
        value = "yes"
    else:
        return None
    return FieldCandidate(
        name="breastfeeding", value=value, span=(0, 0), match_type="loose"
    )


def _vaccines(text: str) -> FieldCandidate | None:
    names = []
    for pattern, label in (
        (r"\bbcg\b", "BCG"),
        (r"\bopv\b|polio", "OPV"),
        (r"\bhepatitis\s*b\b|\bhep\s*b\b", "Hep B"),
        (r"\bmeasles\b|खसरा", "Measles"),
    ):
        if re.search(pattern, text):
            names.append(label)
    if not names:
        return None
    return FieldCandidate(
        name="vaccines_given", value=names, span=(0, 0), match_type="strict"
    )


def _referred(text: str) -> FieldCandidate | None:
    match = re.search(
        r"(?:referred|refer|bheja)\s*(?:to|ko)?\s*"
        r"(phc|chc|hospital|doctor|घर|अस्पताल)?",
        text,
    )
    if match is None:
        return None
    target = match.group(1) or "referral"
    return FieldCandidate(
        name="referred_to", value=target.upper() if target.isascii() else target,
        span=match.span(), match_type="strict"
    )


def extract(raw: str, today: date) -> Extraction:
    """Extract every field candidate from one transcript."""
    normalized = normalize(raw)
    text = normalized.text
    candidates: dict[str, FieldCandidate] = {}

    village = _village(text)
    village_value = str(village.value) if village is not None else None
    person = _person(raw, village_value)
    _add(candidates, person.candidate)
    guardian_value = (
        person.kin_reference.get("head") if person.kin_reference else None
    )
    if guardian_value is None:
        explicit = re.search(
            r"(?:w/o|wife\s+of|guardian|husband|pati)\s*[:\-]?\s*([a-z\u0900-\u097f]{2,})",
            text,
        )
        if explicit is not None:
            guardian_value = explicit.group(1).capitalize()
    if guardian_value:
        _add(
            candidates,
            FieldCandidate(
                name="guardian_name",
                value=str(guardian_value),
                span=(0, 0),
                match_type="strict",
                notes=("guardian_from_relation",),
            ),
        )
    # "Ramesh ki patni Sunita" names the patient after the relationship. The
    # generic parser intentionally refuses to invent her, so use the explicit
    # name only when it was actually spoken.
    if "name" not in candidates and person.kin_reference:
        explicit_name = re.search(
            r"(?:patni|wife|biwi|पत्नी)\s+([a-z\u0900-\u097f]{2,})", text
        )
        if (
            explicit_name is not None
            and explicit_name.group(1).lower() not in NAME_STOPWORDS
        ):
            _add(
                candidates,
                FieldCandidate(
                    name="name",
                    value=explicit_name.group(1).capitalize(),
                    span=explicit_name.span(1),
                    match_type="strict",
                ),
            )
    _add(candidates, village)
    _add(candidates, _tola(text))
    _add(candidates, _phone(text))
    _add(candidates, _lmp_date(text, today))
    _add(candidates, _cord(text))
    _add(candidates, _breastfeeding(text))
    _add(candidates, _vaccines(text))
    _add(candidates, _referred(text))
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
    weight = _weight(text)
    if weight is not None and baby_context and not pregnancy_context:
        weight = FieldCandidate(
            name="baby_weight_kg",
            value=weight.value,
            span=weight.span,
            match_type=weight.match_type,
            notes=(*weight.notes, "baby_weight_context"),
        )
    _add(candidates, weight)
    _add(candidates, _blood_sugar(text))
    _add(candidates, _conditions(text))
    _add(candidates, _history_list("procedures", text, PROCEDURE_PATTERNS))
    _add(candidates, _history_list("medications", text, MEDICATION_PATTERNS))
    _add(candidates, _symptoms(text))
    _add(candidates, _next_visit(text, today))
    # Config-driven measurements: adding a vital is a JSON edit, not a new branch
    # here. The first match per field wins, like every other candidate.
    for found in measurements.parse_all(text):
        _add(
            candidates,
            FieldCandidate(
                name=found.name,
                value=found.value,
                span=found.span,
                match_type="strict",
                notes=found.notes,
            ),
        )

    # Derived HBNC day: the newborn's age in days is the day of the HBNC
    # contact. It is deliberately labelled as an age-derived value, not a
    # claimed schedule day.
    age = candidates.get("baby_age_days")
    if age is not None:
        _add(
            candidates,
            FieldCandidate(
                name="hbnc_day",
                value=age.value,
                span=age.span,
                match_type="strict",
                notes=("derived_from_baby_age",),
            ),
        )
    measured_temp = candidates.get("temp_c")
    if measured_temp is not None and baby_context:
        _add(
            candidates,
            FieldCandidate(
                name="temp_f",
                value=round(float(measured_temp.value) * 9 / 5 + 32, 1),
                span=measured_temp.span,
                match_type="loose",
                match_score=0.8,
                notes=("derived_from_celsius",),
            ),
        )

    return Extraction(
        normalized=normalized,
        candidates=candidates,
        visit_kind=lexicon.detect_visit_kind(text),
        kin_reference=person.kin_reference,
        resolved_conditions=_cured_conditions(text),
    )
