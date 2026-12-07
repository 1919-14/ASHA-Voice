"""Config-driven measurements (temperature, heart rate, SpO2, breathing rate).

Adding a measurement should be a JSON edit, not a new branch in the extractor. Each
entry supplies its labels, unit, plausibility range, regex patterns, read-back prompts
and any symptom that requires it. Extraction, scoring, display, planning and answer
parsing all read this registry.

Patterns run on the normalised transcript. Group 1 is the value; group 2 is an optional
unit. Temperature is stored in Celsius. A unitless value is only guessed when the
number could be one or the other: 90-111 is read as Fahrenheit and 32-44 as Celsius.
Anything else keeps its raw number and is rejected by the plausibility range, so
"fever 120 degree" is not quietly turned into a survivable 48.9 C.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.nlp.numbers import extract_numbers

DATA = Path(__file__).resolve().parent.parent / "data" / "measurements.json"


@dataclass(frozen=True)
class MeasurementSpec:
    name: str
    label_en: str
    label_hinglish: str
    unit: str
    value_type: str
    min_value: float
    max_value: float
    patterns: tuple[str, ...]
    prompt_en: str
    prompt_hinglish: str
    missing_prompt_en: str
    missing_prompt_hinglish: str

    def convert(self, raw: float, unit: str = "") -> tuple[float, tuple[str, ...]]:
        notes: list[str] = []
        value = float(raw)
        if self.name == "temp_c":
            spoken_unit = unit.strip().lower()
            if spoken_unit in {"f", "fahrenheit"}:
                # An explicit unit is always respected, then range-checked: 120 F
                # still converts to 48.9 C and is rejected by the bounds.
                value = (value - 32) * 5 / 9
                notes.append("temperature_from_fahrenheit")
            elif not spoken_unit:
                # No unit: only infer a scale when the number cannot be the other
                # one. 90-111 is Fahrenheit; 32-44 is Celsius. Anything else is
                # kept as spoken so plausibility marks it invalid instead of
                # inventing a survivable reading.
                if 90 <= value <= 111:
                    value = (value - 32) * 5 / 9
                    notes.append("temperature_from_fahrenheit")
            value = round(value, 1)
        elif self.value_type == "integer":
            value = int(round(value))
        return value, tuple(notes)

    def plausible(self, value: Any) -> bool:
        if not isinstance(value, int | float) or isinstance(value, bool):
            return False
        return self.min_value <= float(value) <= self.max_value

    def display(self, value: Any) -> str:
        if self.value_type == "decimal":
            text = f"{float(value):.1f}".rstrip("0").rstrip(".")
        else:
            text = str(int(round(float(value))))
        separator = " " if self.unit == "bpm" else ""
        return f"{text}{separator}{self.unit}"

    def prompt(self, lang: str, display: str) -> str:
        template = self.prompt_en if lang == "en" else self.prompt_hinglish
        return template.format(display=display, label=self.label_en)

    def missing_prompt(self, lang: str) -> str:
        return self.missing_prompt_en if lang == "en" else self.missing_prompt_hinglish


@dataclass(frozen=True)
class FoundMeasurement:
    name: str
    value: float
    span: tuple[int, int]
    notes: tuple[str, ...]


@lru_cache(maxsize=1)
def specs() -> dict[str, MeasurementSpec]:
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    raw = payload.get("measurements")
    if not isinstance(raw, dict):
        return {}
    result: dict[str, MeasurementSpec] = {}
    for name, entry in raw.items():
        result[str(name)] = MeasurementSpec(
            name=str(name),
            label_en=str(entry.get("label_en", name)),
            label_hinglish=str(entry.get("label_hinglish", name)),
            unit=str(entry.get("unit", "")),
            value_type=str(entry.get("value_type", "integer")),
            min_value=float(entry.get("min", 0)),
            max_value=float(entry.get("max", 1_000_000)),
            patterns=tuple(str(pattern) for pattern in entry.get("patterns", [])),
            prompt_en=str(entry.get("prompt_en", "Was {display} correct?")),
            prompt_hinglish=str(entry.get("prompt_hinglish", "{display}, sahi hai?")),
            missing_prompt_en=str(entry.get("missing_prompt_en", "What was the value?")),
            missing_prompt_hinglish=str(
                entry.get("missing_prompt_hinglish", "Value kitni thi?")
            ),
        )
    return result


def get(name: str) -> MeasurementSpec | None:
    return specs().get(name)


def is_measurement(name: str) -> bool:
    return name in specs()


def label(name: str, lang: str) -> str | None:
    spec = get(name)
    if spec is None:
        return None
    return spec.label_en if lang == "en" else spec.label_hinglish


def unit(name: str) -> str | None:
    spec = get(name)
    return spec.unit if spec else None


def display_value(name: str, value: Any) -> str | None:
    spec = get(name)
    return spec.display(value) if spec else None


def prompt(name: str, lang: str, display: str) -> str | None:
    spec = get(name)
    return spec.prompt(lang, display) if spec else None


def is_plausible(name: str, value: Any) -> bool | None:
    spec = get(name)
    return spec.plausible(value) if spec else None


def parse_all(text: str) -> list[FoundMeasurement]:
    """Every configured measurement named in the text, first match per field."""
    found: list[FoundMeasurement] = []
    seen: set[str] = set()
    for spec in specs().values():
        if spec.name in seen:
            continue
        for pattern in spec.patterns:
            match = re.search(pattern, text, re.IGNORECASE)
            if match is None:
                continue
            try:
                raw = float(match.group(1))
            except (TypeError, ValueError):
                continue
            unit = match.group(2) if match.lastindex and match.lastindex >= 2 else ""
            value, notes = spec.convert(raw, unit or "")
            found.append(
                FoundMeasurement(
                    name=spec.name,
                    value=value,
                    span=match.span(1),
                    notes=notes,
                )
            )
            seen.add(spec.name)
            break
    return found


def parse_answer(name: str, utterance: str) -> Any | None:
    """Parse a spoken correction, with a bare-number fallback for read-backs."""
    spec = get(name)
    if spec is None:
        return None
    text = utterance.strip()
    if not text:
        return None

    for pattern in spec.patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match is None:
            continue
        try:
            raw = float(match.group(1))
        except (TypeError, ValueError):
            return None
        unit = match.group(2) if match.lastindex and match.lastindex >= 2 else ""
        value, _notes = spec.convert(raw, unit or "")
        return value

    numbers = extract_numbers(text)
    if len(numbers) != 1:
        return None
    unit = "f" if re.search(r"(?:fahrenheit|°f|\bf\b)", text) else ""
    if re.search(r"(?:celsius|°c|\bc\b)", text):
        unit = "c"
    value, _notes = spec.convert(float(numbers[0]), unit)
    return value


def required_for_symptoms(symptoms: Any) -> list[MeasurementSpec]:
    """Measurements that should be asked for when a symptom was recorded."""
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    mapping = payload.get("required_with_symptoms") or {}
    if not isinstance(mapping, dict) or not isinstance(symptoms, list | tuple):
        return []
    required: list[MeasurementSpec] = []
    seen: set[str] = set()
    for symptom in symptoms:
        for name in mapping.get(str(symptom), []):
            spec = get(str(name))
            if spec is not None and spec.name not in seen:
                required.append(spec)
                seen.add(spec.name)
    return required


def reset_cache() -> None:
    """Test hook for editing the JSON between cases."""
    specs.cache_clear()
