"""Provider selection. One place that decides whether AI assist exists.

Tests replace the providers through `set_providers`, so no test needs a key and no
test can reach the network by accident.
"""

from __future__ import annotations

from app.config import llm_available, llm_model, stt_model
from app.llm.groq import GroqLlmProvider
from app.llm.provider import LlmProvider, SttProvider

_llm: LlmProvider | None = None
_stt: SttProvider | None = None


def get_llm() -> LlmProvider | None:
    """A configured LLM provider, or None when no key or the kill switch is off."""
    global _llm
    if not llm_available():
        return None
    if _llm is None:
        _llm = GroqLlmProvider()
    return _llm


def get_stt() -> SttProvider | None:
    global _stt
    if not llm_available():
        return None
    if _stt is None:
        _stt = GroqLlmProvider()
    return _stt


def set_providers(
    llm: LlmProvider | None = None, stt: SttProvider | None = None
) -> None:
    """Test hook. Passing None clears the cached provider."""
    global _llm, _stt
    _llm = llm
    _stt = stt


def reset_providers() -> None:
    set_providers(None, None)


def describe() -> dict[str, object]:
    """Capabilities for the UI. Never includes the key or any part of it."""
    on = llm_available()
    return {
        "llm": on,
        "stt": on,
        "llm_model": llm_model(),
        "stt_model": stt_model(),
    }
