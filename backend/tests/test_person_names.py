"""FIX-1: honorifics, kin words and visit-context names.

The four reproduced failures were `name = "Ji"`, `"Devi"`, `"Bhai"` and `"Didi"`.
Every case below checks the value, and the adversarial generator checks the
invariant that matters more than any single sentence: an address word, kin role or
function word is never returned as a patient name.
"""

from __future__ import annotations

import json
import random
from datetime import date
from pathlib import Path

import pytest

from app.nlp import honorifics, lexicon
from app.nlp.extractor import extract

TODAY = date(2026, 12, 6)

# (transcript, expected name or None, expected kin_reference or None)
CASES: list[tuple[str, str | None, dict[str, str | None] | None]] = [
    # The four reproduced failures.
    ("hum sunita ji ke ghar pe hai", "sunita", None),
    ("sunita devi ke ghar me hai", "sunita devi", None),
    ("ramesh bhai ki wife ka BP 130 by 90", None, {"head": "Ramesh", "relation": "wife"}),
    ("sunita didi ke ghar pe hu", "sunita", None),
    # Titles dropped, surname suffixes kept, titles on either side.
    ("sunita devi ji ka BP 120 by 80", "sunita devi", None),
    ("ji sunita ka BP 120/80", "sunita", None),
    ("smt sunita ka BP 120/80", "sunita", None),
    ("mataji sunita ka BP 120/80", "sunita", None),
    ("sunita ji devi ke ghar", "sunita", None),
    ("sunita kumari ka BP", "sunita kumari", None),
    ("sunita bai ka BP", "sunita bai", None),
    ("sunita rani ka BP", "sunita rani", None),
    ("ramesh singh ka BP 130/90", "ramesh singh", None),
    ("kumar sunita ka BP", "sunita", None),
    ("sunita ben ka BP", "sunita", None),
    ("sunita aunty ke ghar", "sunita", None),
    ("sunita mausi ka BP", "sunita", None),
    # Visit context: the person whose house was visited.
    ("sunita ke ghar aaye hain", "sunita", None),
    ("hum sunita ke yahan se aaye", "sunita", None),
    ("sunita ji ke ghar pe BP 120 by 80", "sunita", None),
    ("hum to sunita ji ke ghar gaye the", "sunita", None),
    ("sunita ji ke ghar se aaye", "sunita", None),
    ("sunita ke ghar se BP", "sunita", None),
    ("kanchan ji ke yahan BP 130 by 90 hai", "kanchan", None),
    # Relation words and object markers.
    ("sunita ka BP", "sunita", None),
    ("sunita ji ka BP", "sunita", None),
    ("sunita ji ki BP", "sunita", None),
    ("sunita se BP poocha", "sunita", None),
    ("sunita ko bukhar hai", "sunita", None),
    ("sunita ko dawa di", "sunita", None),
    ("aaj sunita ji ka BP", "sunita", None),
    ("Kavita ko bukhar hai, BP 110/70", "kavita", None),
    ("Rukhsana bano ko BP 150/100 hai", "rukhsana bano", None),
    # Kinship: the head is not the patient.
    ("Sunita ki beti ko do din se bukhar hai", None, {"head": "Sunita", "relation": "daughter"}),
    ("ramesh bhai ki maa ka BP", None, {"head": "Ramesh", "relation": "mother"}),
    ("ramesh bhai ke papa ka BP", None, {"head": "Ramesh", "relation": "father"}),
    ("Sunita ki behen ka BP 120 by 80", None, {"head": "Sunita", "relation": "sister"}),
    ("Sunita ka bhai aaya", None, {"head": "Sunita", "relation": "brother"}),
    ("sunita didi ki beti ka BP", None, {"head": "Sunita", "relation": "daughter"}),
    ("sunita ben ki beti", None, {"head": "Sunita", "relation": "daughter"}),
    ("mere pati ka BP 140 by 90", None, {"head": None, "relation": "husband"}),
    ("mere pati ki BP", None, {"head": None, "relation": "husband"}),
    ("uski beti ko bukhar hai", None, {"head": None, "relation": "daughter"}),
    # Self-introduction: "mera naam X hai". The lead must sit next to "naam", so a
    # relative's name is never taken as the patient's.
    ("mera naam sunita hai", "sunita", None),
    ("mera naam sunita devi hai", "sunita devi", None),
    ("hamara naam ramesh hai", "ramesh", None),
    ("mera naam kya hai", None, None),
    ("mera naam hai", None, None),
    ("mere pati ka naam ramesh hai", None, {"head": None, "relation": "husband"}),
    ("meri beti ka naam sunita hai", None, {"head": None, "relation": "daughter"}),
    ("my name is sunita", "sunita", None),
    ("मेरा नाम सुनीता है", "sunita", None),
    (
        "mujhe thyroid hai 12.5, aur mujhe sugar hai 205 aur mujhe heart desease "
        "hai aur meri enjio plasty hui hai. aur mera naam sunita hai",
        "sunita",
        None,
    ),
    # Greetings.
    ("namaste, sunita, aaj BP 120 by 80", "sunita", None),
    ("namaste, mera naam sunita hai", "sunita", None),
    ("hello sunita", "sunita", None),
    ("namaste ji sunita", "sunita", None),
    ("namaste, sunita devi", "sunita devi", None),
    # No patient named.
    ("Kodariya me rehta hai", None, None),
    ("gaon Rampur me rehta hai", None, None),
    ("BP ki dawa chal rahi hai", None, None),
    ("hamare bachche ka teeka", None, None),
    ("aaj BP 120 by 80 hai", None, None),
    # Name after a comma, and a lone name.
    ("BP 120 by 80, sunita ji", "sunita", None),
    ("Sunita. BP 120 by 80", "sunita", None),
    ("Sunita", "sunita", None),
    ("Ram Kodariya me rehta hai", "ram", None),
    # Devanagari.
    ("हम सुनीता जी के घर पर हैं", "sunita", None),
    ("सुनीता देवी का बीपी 120 बटा 80 है", "sunita devi", None),
    ("सुनीता जी का बीपी", "sunita", None),
    ("रमेश भाई की पत्नी का बीपी 130 बटा 90", None, {"head": "रमेश", "relation": "wife"}),
    ("सुनीता की बेटी को बुखार है", None, {"head": "Sunita", "relation": "daughter"}),
    ("नमस्ते सुनीता", "sunita", None),
    ("सुनीता जी के घर से", "sunita", None),
]


def _name_of(transcript: str) -> str | None:
    candidate = extract(transcript, TODAY).candidates.get("name")
    return None if candidate is None else str(candidate.value)


@pytest.mark.parametrize(("transcript", "expected_name", "expected_kin"), CASES)
def test_person_table(
    transcript: str, expected_name: str | None, expected_kin: dict[str, str | None] | None
) -> None:
    extraction = extract(transcript, TODAY)
    candidate = extraction.candidates.get("name")
    actual = None if candidate is None else str(candidate.value)

    if expected_name is None:
        assert actual is None, f"{transcript!r} produced a name {actual!r}"
    else:
        assert actual is not None, f"{transcript!r} produced no name"
        assert actual.lower() == expected_name.lower()

    assert extraction.kin_reference == expected_kin


def test_the_table_is_long_enough() -> None:
    assert len(CASES) >= 60


@pytest.mark.parametrize(("transcript", "_name", "_kin"), CASES)
def test_no_address_word_is_ever_a_name(
    transcript: str, _name: str | None, _kin: dict[str, str | None] | None
) -> None:
    extraction = extract(transcript, TODAY)
    candidate = extraction.candidates.get("name")
    if candidate is None:
        return
    parts = str(candidate.value).split()
    # The first token is the person. A surname suffix may follow it on purpose
    # ("Sunita Devi"), but it can never stand alone as the name.
    assert not honorifics.is_title(parts[0].lower())
    assert not honorifics.is_surname_suffix(parts[0].lower())
    assert not honorifics.is_pronoun(parts[0].lower())
    for token in parts:
        lowered = token.lower()
        assert not honorifics.is_title(lowered)
        assert honorifics.kin_role(lowered) is None
        assert lowered not in {"ka", "ki", "ke", "ko", "se", "ne", "hai", "hain"}


# ---------------------------------------------------------------------------
# Adversarial generator.


TITLES = ("ji", "didi", "bhai", "ben", "devi", "smt", "aunty")
KINS = (
    ("wife", "ki wife"),
    ("daughter", "ki beti"),
    ("mother", "ki maa"),
    ("father", "ke papa"),
    ("sister", "ki behen"),
)
FILLERS = ("", "aaj ", "kal ", "phir se ")
TEMPLATES = (
    "{name} {title} ka BP 120 by 80 hai",
    "hum {name} {title} ke ghar pe hai",
    "{name} {title} ki {kin} ka BP 130 by 90",
    "{name} ko bukhar hai",
    "{name} {title} ke ghar se aaye",
    "{title} {name} ka BP 120 by 80",
)
GENERATED = 2000
SEED = 7


def _sentences() -> list[tuple[str, str, bool]]:
    """(sentence, head name, expect a patient name)."""
    random.seed(SEED)
    names = [name for name in lexicon.names() if len(name) >= 4]
    out: list[tuple[str, str, bool]] = []
    while len(out) < GENERATED:
        name = random.choice(names)
        title = random.choice(TITLES)
        template = random.choice(TEMPLATES)
        filler = random.choice(FILLERS)
        role, phrase = random.choice(KINS)
        expect_name = "{kin}" not in template
        text = template.format(
            name=name.lower(), title=title, kin=phrase.split(" ", 1)[1]
        )
        out.append((filler + text, name, expect_name))
    return out


def test_adversarial_no_address_word_and_no_crash() -> None:
    titles = honorifics.titles()
    for sentence, _head, _expect in _sentences():
        extraction = extract(sentence, TODAY)
        candidate = extraction.candidates.get("name")
        if candidate is None:
            continue
        parts = str(candidate.value).lower().split()
        assert parts, sentence
        assert parts[0] not in titles, sentence
        assert honorifics.kin_role(parts[0]) is None, sentence


def test_adversarial_recovery_rate() -> None:
    """Known names are recovered; the rate is reported in docs/NLP_RESULTS.md."""
    expected = recovered = kin_cases = kin_with_name = 0
    for sentence, head, expect_name in _sentences():
        extraction = extract(sentence, TODAY)
        candidate = extraction.candidates.get("name")
        actual = None if candidate is None else str(candidate.value)
        if expect_name:
            expected += 1
            if actual is not None and actual.lower().startswith(head.lower()):
                recovered += 1
        else:
            kin_cases += 1
            if actual is not None:
                kin_with_name += 1

    rate = recovered / expected
    assert kin_with_name == 0, "a kin phrase must not produce a patient name"
    assert kin_cases > 0
    # A fallback is better than a wrong name, but the point of FIX-1 is that the
    # common shapes do not fall through, so the bar is high.
    assert rate >= 0.85, f"recovery rate {rate:.3f} is below the stated bar"


def test_reported_rate_is_the_one_written_down() -> None:
    """The figure in docs/NLP_RESULTS.md must be reproducible from this test."""
    path = Path(__file__).resolve().parent.parent.parent / "docs" / "NLP_RESULTS.md"
    if not path.exists():
        pytest.skip("results file not written yet")
    expected = recovered = 0
    for sentence, head, expect_name in _sentences():
        if not expect_name:
            continue
        expected += 1
        candidate = extract(sentence, TODAY).candidates.get("name")
        if candidate is not None and str(candidate.value).lower().startswith(head.lower()):
            recovered += 1
    rate = recovered / expected
    text = json.dumps(path.read_text(encoding="utf-8"))
    assert f"{rate * 100:.1f}" in text, f"{rate * 100:.1f} not in docs/NLP_RESULTS.md"
