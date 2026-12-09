"""GLiNER2.5 extraction service for ASHA-Voice.

This runs as a Docker Space and is called by the ASHA-Voice backend in parallel
with its rules. It is deliberately dumb: text in, spans out, no storage, no
logging of the transcript, and a hard cap on how long one request may hold the
model.

The ASHA-Voice backend must never depend on this service being up. When it is
cold, paused, or slow, extraction still returns the rules result.
"""

from __future__ import annotations

import hmac
import os
import threading
import time
from collections.abc import AsyncIterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

SERVICE_VERSION = "0.1.0"
MODEL_ID = os.getenv("GLINER_MODEL", "fastino/gliner2.5-multi-v1")
MODEL_REVISION = os.getenv("GLINER_REVISION") or None
MAX_CHARS = int(os.getenv("GLINER_MAX_CHARS", "1000"))
INFERENCE_TIMEOUT_SECONDS = float(os.getenv("GLINER_TIMEOUT_SECONDS", "8"))

# What the note can contain. Labels are descriptions, not diagnoses; the backend
# canonicalises each span onto its own codes before anything is scored.
DEFAULT_LABELS: tuple[str, ...] = (
    "patient_name",
    "condition",
    "symptom",
    "procedure",
    "medication",
    "measurement",
)
MAX_LABELS = 12

# A fixed, tiny utterance used by /warm. It keeps the weights resident, so the
# first real request is never the one paying for the model to load.
WARM_TEXT = "mera naam sunita hai aur mujhe sugar hai"
WARM_LABELS = ["patient_name", "condition"]

_state: dict[str, Any] = {
    "model": None,
    "error": None,
    "load_seconds": None,
    "loaded_at": None,
}
_state_lock = threading.Lock()
# One worker: inference is CPU bound and the Space has two vCPUs. Queueing beats
# thrashing, and the backend's own timeout bounds how long a caller waits.
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="gliner")

@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Load on a background thread so /health answers during the download."""
    threading.Thread(target=load_model, name="gliner-load", daemon=True).start()
    yield


app = FastAPI(
    title="ASHA-Voice GLiNER",
    version=SERVICE_VERSION,
    lifespan=lifespan,
)


class ExtractIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    labels: list[str] | None = Field(default=None, max_length=MAX_LABELS)


class ExtractOut(BaseModel):
    entities: dict[str, list[dict[str, Any]]]
    model: str
    revision: str | None
    latency_ms: float


class HealthOut(BaseModel):
    status: str
    version: str
    model: str
    revision: str | None
    model_loaded: bool
    load_seconds: float | None
    max_rss_mb: float | None = None
    threads: int | None = None
    error: str | None


def require_key(x_api_key: str | None = Header(default=None)) -> None:
    """Reject an unauthenticated call; a Space endpoint is public otherwise."""
    expected = os.getenv("GLINER_API_KEY", "")
    if not expected:
        raise HTTPException(status_code=503, detail="service key not configured")
    if x_api_key is None or not hmac.compare_digest(x_api_key, expected):
        raise HTTPException(status_code=401, detail="invalid key")


# CPU Basic has two vCPUs. Letting torch grab every core just makes the web
# server compete with inference, so the thread count is explicit and reported.
THREADS = int(os.getenv("GLINER_THREADS", "2"))


def _max_rss_mb() -> float | None:
    """Peak RSS in MB, so the bench reports memory instead of guessing it."""
    try:
        import resource

        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)
    except Exception:  # noqa: BLE001 - not available off Linux
        return None


def load_model() -> None:
    """Load the pinned checkpoint once. Failures stay visible in /health."""
    started = time.perf_counter()
    try:
        import torch

        torch.set_num_threads(THREADS)
        from gliner2 import AutoExtractor

        kwargs: dict[str, Any] = {"map_location": "cpu"}
        if MODEL_REVISION:
            kwargs["revision"] = MODEL_REVISION
        model = AutoExtractor.from_pretrained(MODEL_ID, **kwargs)
        with _state_lock:
            _state["model"] = model
            _state["error"] = None
            _state["load_seconds"] = round(time.perf_counter() - started, 3)
            _state["loaded_at"] = time.time()
    except Exception as error:  # noqa: BLE001 - reported, never swallowed
        with _state_lock:
            _state["error"] = f"{type(error).__name__}: {error}"
            _state["load_seconds"] = round(time.perf_counter() - started, 3)


def _infer(model: Any, text: str, labels: list[str]) -> dict[str, Any]:
    result = model.extract_entities(
        text,
        labels,
        include_confidence=True,
        include_spans=True,
    )
    entities = result.get("entities", {}) if isinstance(result, dict) else {}
    return entities if isinstance(entities, dict) else {}


def run_inference(text: str, labels: list[str]) -> dict[str, Any]:
    """One bounded inference. Raises 503 if the model is not ready."""
    model = _state["model"]
    if model is None:
        detail = _state["error"] or "model still loading"
        raise HTTPException(status_code=503, detail=str(detail))
    future = _executor.submit(_infer, model, text, labels)
    try:
        return future.result(timeout=INFERENCE_TIMEOUT_SECONDS)
    except TimeoutError as error:
        raise HTTPException(status_code=504, detail="inference timed out") from error


@app.get("/health", response_model=HealthOut)
def health() -> HealthOut:
    return HealthOut(
        status="ok",
        version=SERVICE_VERSION,
        model=MODEL_ID,
        revision=MODEL_REVISION,
        model_loaded=_state["model"] is not None,
        load_seconds=_state["load_seconds"],
        max_rss_mb=_max_rss_mb(),
        threads=THREADS,
        error=_state["error"],
    )


@app.post("/warm", dependencies=[Depends(require_key)])
def warm() -> dict[str, Any]:
    """One fixed inference: keeps the weights resident and reports load time."""
    started = time.perf_counter()
    entities = run_inference(WARM_TEXT, WARM_LABELS)
    return {
        "status": "ok",
        "model": MODEL_ID,
        "revision": MODEL_REVISION,
        "labels_found": sorted(entities),
        "latency_ms": round((time.perf_counter() - started) * 1000, 1),
    }


@app.post("/extract", response_model=ExtractOut, dependencies=[Depends(require_key)])
def extract(body: ExtractIn) -> ExtractOut:
    labels = [label.strip() for label in (body.labels or DEFAULT_LABELS) if label.strip()]
    if not labels:
        labels = list(DEFAULT_LABELS)
    started = time.perf_counter()
    entities = run_inference(body.text, labels[:MAX_LABELS])
    return ExtractOut(
        entities={str(key): list(value) for key, value in entities.items()},
        model=MODEL_ID,
        revision=MODEL_REVISION,
        latency_ms=round((time.perf_counter() - started) * 1000, 1),
    )
