"""Field metadata for workflow fields that are not numeric measurements.

Keeping labels, ranges, prompts and harm weights in JSON means adding a field does
not bury clinical wording in Python. The registry is deliberately separate from
`measurements.json`: measurements are parsed values (BP-like numbers), while these
are identity, dates and short categorical/text fields.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA = Path(__file__).resolve().parent.parent / "data" / "field_specs.json"


@dataclass(frozen=True)
class FieldSpec:
    name: str
    label_en: str
    label_hinglish: str
    kind: str
    prompt_en: str
    prompt_hinglish: str
    harm_weight: float
    min_value: float | None = None
    max_value: float | None = None
    local_only: bool = False

    def prompt(self, lang: str, display: str) -> str:
        template = self.prompt_en if lang == "en" else self.prompt_hinglish
        return template.format(display=display)

    def plausible(self, value: Any, today: date | None = None) -> bool | None:
        if self.kind == "phone":
            text = str(value)
            return text.isdigit() and len(text) == 10 and text[0] in "6789"
        if self.kind == "date":
            try:
                parsed = date.fromisoformat(str(value))
            except ValueError:
                return False
            return not (
                today is not None and (parsed > today or (today - parsed).days > 340)
            )
        if self.min_value is None or self.max_value is None:
            return None
        if not isinstance(value, int | float) or isinstance(value, bool):
            return False
        return float(self.min_value) <= float(value) <= float(self.max_value)


@lru_cache(maxsize=1)
def specs() -> dict[str, FieldSpec]:
    raw = json.loads(DATA.read_text(encoding="utf-8")).get("fields", {})
    result: dict[str, FieldSpec] = {}
    for name, entry in raw.items():
        range_value = entry.get("range") or {}
        result[str(name)] = FieldSpec(
            name=str(name),
            label_en=str(entry.get("label_en", name)),
            label_hinglish=str(entry.get("label_hinglish", name)),
            kind=str(entry.get("kind", "text")),
            prompt_en=str(entry.get("prompt_en", "Is {display} correct?")),
            prompt_hinglish=str(entry.get("prompt_hinglish", "{display}, sahi hai?")),
            harm_weight=float(entry.get("harm_weight", 1.0)),
            min_value=(
                float(range_value["min"]) if "min" in range_value else None
            ),
            max_value=(
                float(range_value["max"]) if "max" in range_value else None
            ),
            local_only=bool(entry.get("local_only", False)),
        )
    return result


def get(name: str) -> FieldSpec | None:
    return specs().get(name)


def label(name: str, lang: str = "en") -> str | None:
    spec = get(name)
    if spec is None:
        return None
    return spec.label_en if lang == "en" else spec.label_hinglish


def prompt(name: str, lang: str, display: str) -> str | None:
    spec = get(name)
    return spec.prompt(lang, display) if spec else None


def harm_weight(name: str) -> float | None:
    spec = get(name)
    return spec.harm_weight if spec else None


def is_plausible(name: str, value: Any, today: date | None = None) -> bool | None:
    spec = get(name)
    return spec.plausible(value, today) if spec else None
