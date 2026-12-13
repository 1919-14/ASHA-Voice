"""Small interfaces so a second provider is configuration, not a rewrite.

Only Groq is implemented. Sarvam or Gemini would implement the same two methods;
nothing above this layer imports a vendor name.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Literal, Protocol

LlmStatus = Literal[
    "disabled",
    "ok",
    "timeout",
    "rate_limited",
    "auth_failed",
    "model_unavailable",
    "upstream_error",
    "error",
    "invalid_output",
    "rate_limited_local",
    "daily_cap",
]


@dataclass(frozen=True)
class LlmOutcome:
    """What the provider managed to extract, and why it stopped."""

    values: dict[str, object] = field(default_factory=dict)
    status: LlmStatus = "ok"


@dataclass(frozen=True)
class ChatOutcome:
    """One helper reply, or why there is none."""

    text: str = ""
    status: LlmStatus = "ok"


@dataclass(frozen=True)
class Transcription:
    """One cloud transcription. `confidence` is null when the API omits it."""

    text: str
    language: str | None = None
    confidence: float | None = None
    status: str = "ok"


class LlmProvider(Protocol):
    """Turns a transcript into candidate field values."""

    name: str

    def extract(
        self, transcript: str, *, today: date, lang: str
    ) -> LlmOutcome: ...


class ChatProvider(Protocol):
    """Answers one question about the app, inside a fixed system prompt."""

    name: str

    def reply(
        self, messages: list[dict[str, str]], *, system: str
    ) -> ChatOutcome: ...


class SttProvider(Protocol):
    """Turns recorded audio into text."""

    name: str

    def transcribe(
        self,
        audio: bytes,
        *,
        filename: str,
        content_type: str,
        lang: str,
    ) -> Transcription: ...
