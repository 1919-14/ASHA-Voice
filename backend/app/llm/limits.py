"""In-memory protection for a public deployment.

The live Space holds the key, so anyone on the internet can call it. These limits
are deliberately boring: a sliding window per client and a global daily counter,
both in process memory. No dependency, no shared state, no persistence. A restart
resets them, which is acceptable for a demo and stated in the docs.

Over a limit the extraction endpoint still answers, with the rules result and
`meta.llm_status` set to `rate_limited_local` or `daily_cap`. Refusing the visit
because a free model is busy would break the product to protect a key.
"""

from __future__ import annotations

import time
from collections import deque
from datetime import UTC, date, datetime
from threading import Lock

from app.config import chat_daily_cap, daily_caps

LLM_PER_MINUTE = 20
STT_PER_MINUTE = 6
CHAT_PER_MINUTE = 10

ALLOWED = None


class Limits:
    """Per-client sliding windows plus daily counters that reset at UTC midnight."""

    def __init__(
        self,
        llm_per_minute: int = LLM_PER_MINUTE,
        stt_per_minute: int = STT_PER_MINUTE,
        llm_daily_cap: int | None = None,
        stt_daily_cap: int | None = None,
    ) -> None:
        llm_cap, stt_cap = daily_caps()
        self.llm_per_minute = llm_per_minute
        self.stt_per_minute = stt_per_minute
        self.chat_per_minute = CHAT_PER_MINUTE
        self.llm_daily_cap = llm_cap if llm_daily_cap is None else llm_daily_cap
        self.stt_daily_cap = stt_cap if stt_daily_cap is None else stt_daily_cap
        self.chat_daily_cap = chat_daily_cap()

        self._lock = Lock()
        self._llm_calls: dict[str, deque[float]] = {}
        self._stt_calls: dict[str, deque[float]] = {}
        self._chat_calls: dict[str, deque[float]] = {}
        self._day = _utc_day()
        self._llm_today = 0
        self._stt_today = 0
        self._chat_today = 0

    def _roll_day(self) -> None:
        today = _utc_day()
        if today != self._day:
            self._day = today
            self._llm_today = 0
            self._stt_today = 0
            self._chat_today = 0

    def _allow(
        self,
        calls: dict[str, deque[float]],
        client: str,
        per_minute: int,
    ) -> str | None:
        now = time.monotonic()
        window = calls.setdefault(client, deque())
        while window and now - window[0] > 60.0:
            window.popleft()
        if len(window) >= per_minute:
            return "rate_limited_local"
        window.append(now)
        return ALLOWED

    def allow_llm(self, client: str) -> str | None:
        with self._lock:
            self._roll_day()
            if self._llm_today >= self.llm_daily_cap:
                return "daily_cap"
            blocked = self._allow(self._llm_calls, client, self.llm_per_minute)
            if blocked is None:
                self._llm_today += 1
            return blocked

    def allow_stt(self, client: str) -> str | None:
        with self._lock:
            self._roll_day()
            if self._stt_today >= self.stt_daily_cap:
                return "daily_cap"
            blocked = self._allow(self._stt_calls, client, self.stt_per_minute)
            if blocked is None:
                self._stt_today += 1
            return blocked

    def allow_chat(self, client: str) -> str | None:
        with self._lock:
            self._roll_day()
            if self._chat_today >= self.chat_daily_cap:
                return "daily_cap"
            blocked = self._allow(self._chat_calls, client, self.chat_per_minute)
            if blocked is None:
                self._chat_today += 1
            return blocked

    def reset(self) -> None:
        """Test hook: forget every window and counter."""
        with self._lock:
            self._llm_calls.clear()
            self._stt_calls.clear()
            self._chat_calls.clear()
            self._day = _utc_day()
            self._llm_today = 0
            self._stt_today = 0
            self._chat_today = 0


def _utc_day() -> date:
    return datetime.now(UTC).date()


def client_id(host: str | None, forwarded_for: str | None = None) -> str:
    """First `X-Forwarded-For` address when present, otherwise the socket peer."""
    if forwarded_for:
        first = forwarded_for.split(",")[0].strip()
        if first:
            return first
    return host or "unknown"


limits = Limits()
