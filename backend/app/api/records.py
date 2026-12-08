"""Record sync endpoints.

These are an extension beyond the supplied contract, which covers extraction and
answers only. The shapes are documented in `docs/RECORDS_API.md` and enforced by
`tests/test_records.py`; the contract copy itself is left byte-identical.

Idempotency is the whole point: the browser keeps a queue and may send the same record
on reconnect, after a retry, or twice if a response was lost. Saving the same id twice
must not create two records.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import ValidationError

from app import auth
from app.schemas import (
    MetricsResponse,
    RecordIn,
    RecordSaved,
    RecordsResponse,
    RecordUpdate,
    RecordUpdated,
    RejectedRecord,
    StoredRecord,
    SyncRequest,
    SyncResponse,
)
from app.storage import Store
from app.summary import local_summary

router = APIRouter(tags=["records"])

_store = Store()


def get_store() -> Store:
    """Dependency so tests can point at a temporary database."""
    return _store


@router.post("/records", response_model=RecordSaved)
def create_record(
    record: RecordIn,
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> RecordSaved:
    owner = user["id"] if user else "legacy"
    created = store.save(record.model_dump(), owner_id=owner)
    if created and user is not None:
        store.log_activity(owner, "record_saved", "One visit record")
    return RecordSaved(id=record.id, created=created)


@router.post("/records/sync", response_model=SyncResponse)
def sync_records(
    payload: SyncRequest,
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> SyncResponse:
    """Accept what is valid, reject the rest with reasons, never fail the batch."""
    accepted: list[str] = []
    rejected: list[RejectedRecord] = []
    owner = user["id"] if user else "legacy"
    created_count = 0

    for raw in payload.records:
        try:
            parsed = RecordIn.model_validate(raw)
        except ValidationError as error:
            reasons = [
                f"{_location(item['loc'])}: {item['msg']}".strip(": ")
                for item in error.errors()
            ]
            rejected.append(
                RejectedRecord(id=_id_of(raw), reasons=reasons or ["invalid record"])
            )
            continue

        if store.save(parsed.model_dump(), owner_id=owner):
            created_count += 1
        accepted.append(parsed.id)

    if created_count and user is not None:
        store.log_activity(
            owner,
            "records_synced",
            f"{created_count} new record{'s' if created_count != 1 else ''}",
        )
    return SyncResponse(accepted=accepted, rejected=rejected)


@router.put("/records/{record_id}", response_model=RecordUpdated)
def update_record(
    record_id: str,
    update: RecordUpdate,
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> RecordUpdated:
    """Persist an edit made on the records screen."""
    updated = store.update(
        record_id,
        fields=(
            [field.model_dump() for field in update.fields]
            if update.fields is not None
            else None
        ),
        summary=update.summary,
        corrections=update.corrections,
        conditions_active=update.conditions_active,
        open_issues=(
            [issue.model_dump() for issue in update.open_issues]
            if update.open_issues is not None
            else None
        ),
        owner_id=user["id"] if user else "legacy",
    )
    if updated and user is not None:
        store.log_activity(user["id"], "record_updated", "Record edited")
    return RecordUpdated(id=record_id, updated=updated)


@router.get("/records", response_model=RecordsResponse, response_model_exclude_none=True)
def list_records(
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> RecordsResponse:
    records: list[StoredRecord] = []
    for raw in store.records(owner_id=user["id"] if user else "legacy"):
        record = StoredRecord.model_validate(raw)
        # Records saved before summaries existed have an empty column. The template
        # is deterministic and local, so fill it here instead of showing a card
        # with no summary at all.
        if not record.summary and record.fields:
            values = {field.name: field.value for field in record.fields}
            record = record.model_copy(
                update={"summary": local_summary(values, record.visit_kind)}
            )
        records.append(record)
    return RecordsResponse(records=records, count=len(records))


@router.get("/metrics", response_model=MetricsResponse)
def metrics(
    store: Annotated[Store, Depends(get_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> MetricsResponse:
    return MetricsResponse.model_validate(
        store.metrics(owner_id=user["id"] if user else "legacy")
    )


def _location(location: Any) -> str:
    if isinstance(location, list | tuple):
        return ".".join(str(part) for part in location)
    return str(location)


def _id_of(raw: Any) -> str:
    if isinstance(raw, dict):
        return str(raw.get("id", ""))
    return ""
