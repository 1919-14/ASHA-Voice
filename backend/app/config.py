"""Configuration.

Every value here has a working default, because the app must start with no
environment variables at all. The Dockerfile sets ASHA_DB_PATH to the volume
path; on a developer machine the default writes into the working directory.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

APP_NAME = "ASHA-Voice"
VERSION = "0.5.0"
DEFAULT_DB_PATH = "asha.db"
DB_PATH_ENV = "ASHA_DB_PATH"

# Optional AI assist. Unset is the default and the whole feature is then off:
# the app must work with zero environment variables and no key.
GROQ_API_KEY_ENV = "GROQ_API_KEY"
GROQ_BASE_URL_ENV = "GROQ_BASE_URL"
GROQ_LLM_MODEL_ENV = "GROQ_LLM_MODEL"
GROQ_STT_MODEL_ENV = "GROQ_STT_MODEL"
AI_ASSIST_ENV = "AI_ASSIST"
AI_DAILY_LLM_CAP_ENV = "AI_DAILY_LLM_CAP"
AI_DAILY_STT_CAP_ENV = "AI_DAILY_STT_CAP"

# The in-app helper has its own key, so its spend can be capped and revoked on
# its own. Unset falls back to GROQ_API_KEY, so one key still turns everything on.
GROQ_CHAT_API_KEY_ENV = "GROQ_CHAT_API_KEY"
GROQ_CHAT_MODEL_ENV = "GROQ_CHAT_MODEL"
AI_DAILY_CHAT_CAP_ENV = "AI_DAILY_CHAT_CAP"

DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1"
# Model names change; these are defaults, overridable, and a 404 is handled.
# Groq shut llama-3.3-70b-versatile down for free and developer tiers on 2026-08-16;
# the live Space reported model_unavailable until this moved to the replacement.
DEFAULT_LLM_MODEL = "openai/gpt-oss-120b"
DEFAULT_STT_MODEL = "whisper-large-v3-turbo"
DEFAULT_CHAT_MODEL = "openai/gpt-oss-120b"
DEFAULT_DAILY_LLM_CAP = 500
DEFAULT_DAILY_STT_CAP = 200
DEFAULT_DAILY_CHAT_CAP = 300

# Semantic proposal tier (GLiNER Space). Off unless a URL and key are set, so a
# machine with no configuration behaves exactly as before.
GLINER_ENABLED_ENV = "GLINER_ENABLED"
GLINER_URL_ENV = "GLINER_URL"
GLINER_API_KEY_ENV = "GLINER_API_KEY"
GLINER_MODEL_ENV = "GLINER_MODEL"
DEFAULT_GLINER_MODEL = "fastino/gliner2.5-multi-v1"
GLINER_TIMEOUT_SECONDS = 8.0
GLINER_FAILURES_TO_OPEN = 3
GLINER_COOLDOWN_SECONDS = 60.0

LLM_TIMEOUT_SECONDS = 6.0
STT_TIMEOUT_SECONDS = 15.0
# A chat reply is longer than an extraction, so it gets a longer budget.
CHAT_TIMEOUT_SECONDS = 20.0
MAX_TRANSCRIPT_CHARS = 1000
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_CHAT_MESSAGE_CHARS = 600


def groq_api_key() -> str:
    return os.environ.get(GROQ_API_KEY_ENV, "").strip()


def ai_assist_on() -> bool:
    """`AI_ASSIST=off` is an instant kill switch, whatever the key is."""
    return os.environ.get(AI_ASSIST_ENV, "on").strip().lower() != "off"


def llm_available() -> bool:
    return ai_assist_on() and bool(groq_api_key())


def groq_chat_api_key() -> str:
    """The helper's key, or the shared key when no separate one is set."""
    return os.environ.get(GROQ_CHAT_API_KEY_ENV, "").strip() or groq_api_key()


def chat_available() -> bool:
    return ai_assist_on() and bool(groq_chat_api_key())


def stt_api_key() -> str:
    """Speech uses the main key; the chat key is accepted so one key can do both."""
    return groq_api_key() or groq_chat_api_key()


def stt_available() -> bool:
    return ai_assist_on() and bool(stt_api_key())


def gliner_url() -> str:
    return (os.environ.get(GLINER_URL_ENV) or "").strip().rstrip("/")


def gliner_api_key() -> str:
    return os.environ.get(GLINER_API_KEY_ENV, "").strip()


def gliner_model() -> str:
    return (os.environ.get(GLINER_MODEL_ENV) or DEFAULT_GLINER_MODEL).strip()


def gliner_enabled() -> bool:
    """`GLINER_ENABLED=off` stops outbound text even when a key is configured."""
    if os.environ.get(GLINER_ENABLED_ENV, "on").strip().lower() == "off":
        return False
    return bool(gliner_url()) and bool(gliner_api_key())


def groq_base_url() -> str:
    return (os.environ.get(GROQ_BASE_URL_ENV) or DEFAULT_GROQ_BASE_URL).rstrip("/")


def llm_model() -> str:
    return os.environ.get(GROQ_LLM_MODEL_ENV) or DEFAULT_LLM_MODEL


def stt_model() -> str:
    return os.environ.get(GROQ_STT_MODEL_ENV) or DEFAULT_STT_MODEL


def chat_model() -> str:
    return os.environ.get(GROQ_CHAT_MODEL_ENV) or DEFAULT_CHAT_MODEL


def _read_cap(name: str, default: int) -> int:
    try:
        return max(0, int(os.environ.get(name, default)))
    except (TypeError, ValueError):
        return default


def daily_caps() -> tuple[int, int]:
    return (
        _read_cap(AI_DAILY_LLM_CAP_ENV, DEFAULT_DAILY_LLM_CAP),
        _read_cap(AI_DAILY_STT_CAP_ENV, DEFAULT_DAILY_STT_CAP),
    )


def chat_daily_cap() -> int:
    return _read_cap(AI_DAILY_CHAT_CAP_ENV, DEFAULT_DAILY_CHAT_CAP)


@dataclass(frozen=True)
class Settings:
    """Resolved runtime settings."""

    db_path: Path
    version: str = VERSION

    @property
    def db_parent(self) -> Path | None:
        """Directory that must exist before SQLite can open the file."""
        parent = self.db_path.parent
        return parent if str(parent) not in ("", ".") else None


def get_settings() -> Settings:
    """Build settings from the environment on each call.

    Not cached: tests set and clear ASHA_DB_PATH, and the app has no state worth
    caching for the cost of a dictionary lookup.
    """
    return Settings(db_path=Path(os.environ.get(DB_PATH_ENV, DEFAULT_DB_PATH)))
