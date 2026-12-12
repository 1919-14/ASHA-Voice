"""GLiNER as a proposal tier: HTTP, bounded, never on the critical path.

The Space returns spans. This module turns them into candidates the rest of the
pipeline already understands, using the same pattern tables as the rules, so a
`heart desease` span and a rule hit agree on one code.

A slow or dead Space must never cost a visit: every call has a timeout, failures
open a circuit for a minute, and the caller keeps the rules result either way.
"""

from __future__ import annotations

import re
import threading
import time
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field

import httpx

from app import config
from app.nlp.extractor import (
    CONDITION_PATTERNS,
    MEDICATION_PATTERNS,
    PROCEDURE_PATTERNS,
    FieldCandidate,
)

# Phone numbers and RCH-style identifiers are never sent to another service. A
# reading like 205 or 12.5 is short and stays.
PRIVATE_DIGITS = re.compile(r"\d{6,}")

LABELS: tuple[str, ...] = ("patient_name", "condition", "procedure", "medication")

# Which field a span label fills, and the table that canonicalises it.
SPAN_FIELDS: dict[str, tuple[str, dict[str, str]]] = {
    "condition": ("conditions", CONDITION_PATTERNS),
    "procedure": ("procedures", PROCEDURE_PATTERNS),
    "medication": ("medications", MEDICATION_PATTERNS),
}

# A span below this confidence is not worth a read-back the worker did not ask for.
NAME_CONFIDENCE = 0.5
LIST_SCORE = 0.7


def _elapsed(started: float) -> float:
    return round((time.perf_counter() - started) * 1000, 1)


def strip_private(text: str) -> str:
    """Remove long digit runs before any text leaves the device."""
    return PRIVATE_DIGITS.sub(" ", text)


def canonical_code(span: str, patterns: dict[str, str]) -> str | None:
    for code, pattern in patterns.items():
        if re.search(pattern, span, flags=re.IGNORECASE):
            return code
    return None


@dataclass(frozen=True)
class Proposal:
    """What the semantic tier said, and whether it answered at all."""

    status: str
    candidates: dict[str, FieldCandidate] = field(default_factory=dict)
    # UTH: what was actually called and returned, for the trace view only.
    url: str = ""
    request_body: dict[str, object] | None = None
    http_status: int | None = None
    ms: float | None = None
    entities: dict[str, object] | None = None


def candidates_from_entities(
    entities: dict[str, list[dict[str, object]]],
) -> dict[str, FieldCandidate]:
    """Spans -> the same FieldCandidate shape the rules produce."""
    found: dict[str, FieldCandidate] = {}
    lists: dict[str, set[str]] = {}

    for label, spans in entities.items():
        if not isinstance(spans, list):
            continue
        if label == "patient_name":
            for raw in spans:
                try:
                    score = float(raw.get("confidence", 0.0) or 0.0)
                except (TypeError, ValueError):
                    continue
                text = str(raw.get("text", "") or "").strip()
                if score < NAME_CONFIDENCE or not text:
                    continue
                found["name"] = FieldCandidate(
                    name="name",
                    value=text.capitalize() if text.isascii() else text,
                    span=(int(raw.get("start", 0) or 0), int(raw.get("end", 0) or 0)),
                    match_type="loose",
                    match_score=score,
                    notes=("gliner_proposal",),
                )
                break
            continue

        target = SPAN_FIELDS.get(label)
        if target is None:
            continue
        name, patterns = target
        for raw in spans:
            code = canonical_code(str(raw.get("text", "") or ""), patterns)
            if code is not None:
                lists.setdefault(name, set()).add(code)

    for name, codes in lists.items():
        found[name] = FieldCandidate(
            name=name,
            value=sorted(codes),
            span=(0, 0),
            match_type="loose",
            match_score=LIST_SCORE,
            notes=("gliner_proposal",),
        )
    return found


class GlinerClient:
    """One Space endpoint, one timeout, one circuit."""

    def __init__(
        self,
        url: str = "",
        key: str = "",
        timeout: float = config.GLINER_TIMEOUT_SECONDS,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.url = url.rstrip("/")
        self.key = key
        self.timeout = timeout
        self._http = httpx.Client(transport=transport, timeout=timeout)
        self._failures = 0
        self._open_until = 0.0
        self._lock = threading.Lock()

    def enabled(self) -> bool:
        return bool(self.url) and bool(self.key) and config.ai_assist_on()

    def _circuit_open(self) -> bool:
        with self._lock:
            return time.monotonic() < self._open_until

    def _record(self, ok: bool) -> None:
        with self._lock:
            if ok:
                self._failures = 0
                self._open_until = 0.0
                return
            self._failures += 1
            if self._failures >= config.GLINER_FAILURES_TO_OPEN:
                self._open_until = time.monotonic() + config.GLINER_COOLDOWN_SECONDS

    def propose(self, text: str) -> Proposal:
        """Ask the Space for spans. Never raises: a failure is a status."""
        if not self.enabled():
            return Proposal("disabled")
        if self._circuit_open():
            return Proposal("circuit_open")

        payload = {"text": strip_private(text), "labels": list(LABELS)}
        url = f"{self.url}/extract"
        started = time.perf_counter()
        try:
            response = self._http.post(
                f"{self.url}/extract",
                json=payload,
                headers={"X-API-Key": self.key},
                timeout=self.timeout,
            )
        except httpx.TimeoutException:
            self._record(False)
            return Proposal("timeout", url=url, request_body=payload, ms=_elapsed(started))
        except Exception:  # noqa: BLE001 - any transport failure is the same here
            self._record(False)
            return Proposal("error", url=url, request_body=payload, ms=_elapsed(started))

        ms = _elapsed(started)
        if response.status_code != 200:
            self._record(False)
            return Proposal(
                "error", url=url, request_body=payload, http_status=response.status_code, ms=ms
            )
        self._record(True)
        try:
            body = response.json()
        except ValueError:
            return Proposal(
                "invalid_output", url=url, request_body=payload, http_status=200, ms=ms
            )
        entities = body.get("entities") if isinstance(body, dict) else None
        if not isinstance(entities, dict):
            return Proposal(
                "invalid_output", url=url, request_body=payload, http_status=200, ms=ms
            )
        return Proposal(
            "ok",
            candidates_from_entities(entities),
            url=url,
            request_body=payload,
            http_status=200,
            ms=ms,
            entities=entities,
        )


_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="gliner-http")
_client: GlinerClient | None = None
_client_lock = threading.Lock()


def client() -> GlinerClient:
    global _client
    with _client_lock:
        if _client is None:
            _client = GlinerClient(url=config.gliner_url(), key=config.gliner_api_key())
        return _client


def reset_client() -> None:
    """For tests and for a config change without a restart."""
    global _client
    with _client_lock:
        _client = None


def submit(target: GlinerClient, text: str) -> Future[Proposal]:
    """Start the call now, so it overlaps the rules instead of following them."""
    return _POOL.submit(target.propose, text)


def resolve(future: Future[Proposal], timeout: float) -> Proposal:
    try:
        return future.result(timeout=timeout)
    except Exception:  # noqa: BLE001 - a timeout or a crashed worker is a status
        return Proposal("timeout")


Handler = Callable[[httpx.Request], httpx.Response]
