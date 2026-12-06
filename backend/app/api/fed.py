"""FED-2: simulated federated analytics, not federated learning.

Devices send only noisy local counts (the simulation adds the noise; this endpoint
accepts what it is given and cannot verify it). The server publishes an entry only
when at least `k` distinct devices reported it. There is no secure aggregation and
no claim of one: the k threshold is the only privacy control here.
"""

from __future__ import annotations

from collections import defaultdict
from threading import Lock
from typing import Annotated

from fastapi import APIRouter, Query

from app.schemas import (
    FedLexiconEntry,
    FedLexiconResponse,
    FedReport,
    FedReportAck,
)

router = APIRouter(tags=["federated"])

MIN_DEVICES = 2
DEFAULT_K = 3
MAX_K = 10

_lock = Lock()
# device -> (key, kind) -> count. Re-reporting from the same device replaces the
# entry, so the same correction counted twice cannot inflate a device's weight.
_reports: dict[str, dict[tuple[str, str], int]] = {}


def reset() -> None:
    """Test hook; the demo deliberately keeps this in memory."""
    with _lock:
        _reports.clear()


@router.post("/fed/report", response_model=FedReportAck)
def report(payload: FedReport) -> FedReportAck:
    with _lock:
        device = _reports.setdefault(payload.device_id, {})
        for entry in payload.entries:
            device[(entry.key, entry.kind)] = int(entry.count)
    return FedReportAck(accepted=len(payload.entries), device_id=payload.device_id)


@router.get("/fed/lexicon", response_model=FedLexiconResponse)
def lexicon(
    k: Annotated[int, Query(ge=MIN_DEVICES, le=MAX_K)] = DEFAULT_K,
) -> FedLexiconResponse:
    with _lock:
        devices = len(_reports)
        rows: dict[tuple[str, str], list[int]] = defaultdict(list)
        for entries in _reports.values():
            for key, count in entries.items():
                rows[key].append(count)

    published = [
        FedLexiconEntry(key=key, kind=kind, devices=len(counts), count=sum(counts))
        for (key, kind), counts in rows.items()
        if len(counts) >= k
    ]
    published.sort(key=lambda entry: (-entry.devices, -entry.count, entry.key))
    return FedLexiconResponse(entries=published, devices=devices, threshold=k)
