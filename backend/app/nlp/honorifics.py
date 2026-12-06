"""Address words around a person's name.

A note says "sunita ji ke ghar", "sunita devi", "ramesh bhai ki wife ka BP".
The name is not the token next to the relation word: that token is often an
honorific, which is why the extractor once returned "Ji", "Devi" and "Bhai" as
patient names.

Three classes come from the data file:

- `titles` are dropped from the display name ("Sunita ji" -> "Sunita").
- `surname_suffixes` stay part of it ("Sunita Devi").
- `kin_roles` mark a phrase that names the patient indirectly. "Ramesh ki wife"
  means the patient is Ramesh's wife, not Ramesh, so no patient name is returned
  and the planner has to ask for one.

Everything is data, so a native speaker can extend the lists without touching
this code.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


@lru_cache(maxsize=1)
def _data() -> dict[str, object]:
    raw = json.loads((DATA_DIR / "honorifics.json").read_text(encoding="utf-8"))
    assert isinstance(raw, dict)
    return raw


@lru_cache(maxsize=1)
def titles() -> frozenset[str]:
    raw = _data().get("titles", [])
    assert isinstance(raw, list)
    return frozenset(str(word).lower() for word in raw)


@lru_cache(maxsize=1)
def surname_suffixes() -> frozenset[str]:
    raw = _data().get("surname_suffixes", [])
    assert isinstance(raw, list)
    return frozenset(str(word).lower() for word in raw)


@lru_cache(maxsize=1)
def kin_roles() -> dict[str, str]:
    """Word to role. A word can only be one role; the data file decides."""
    raw = _data().get("kin_roles", {})
    assert isinstance(raw, dict)
    roles: dict[str, str] = {}
    for role, words in raw.items():
        assert isinstance(words, list)
        for word in words:
            roles[str(word).lower()] = str(role)
    return roles


@lru_cache(maxsize=1)
def pronouns() -> frozenset[str]:
    raw = _data().get("pronouns", [])
    assert isinstance(raw, list)
    return frozenset(str(word).lower() for word in raw)


def is_title(word: str) -> bool:
    return word.lower() in titles()


def is_surname_suffix(word: str) -> bool:
    return word.lower() in surname_suffixes()


def kin_role(word: str) -> str | None:
    return kin_roles().get(word.lower())


def is_pronoun(word: str) -> bool:
    return word.lower() in pronouns()


def is_address_word(word: str) -> bool:
    """A word that can never be a name on its own."""
    lowered = word.lower()
    return (
        lowered in titles()
        or lowered in surname_suffixes()
        or lowered in kin_roles()
        or lowered in pronouns()
    )
