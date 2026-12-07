"""SQLite storage for synced visit records.

The database lives on a single file (a Docker volume, `/data` in the container) and
tables are created on first use, never at import time: starting the process must not
touch the disk, because the clean-start test checks that the API is healthy before
anything is written.

Records are keyed by the id the browser generated, so syncing the same record twice is
a no-op rather than a duplicate. That is what makes "sync now" and "reconnect" safe to
run whenever.
"""

from __future__ import annotations

import json
import os
import sqlite3
import statistics
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = "/data/asha.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS records (
    id              TEXT PRIMARY KEY,
    saved_at        TEXT NOT NULL,
    received_at     TEXT NOT NULL,
    visit_kind      TEXT NOT NULL,
    transcript      TEXT NOT NULL,
    lang            TEXT NOT NULL,
    noise_level     TEXT NOT NULL,
    asr_confidence  REAL,
    corrections     INTEGER NOT NULL DEFAULT 0,
    readbacks       INTEGER NOT NULL DEFAULT 0,
    duration_ms     INTEGER,
    alerts_json     TEXT NOT NULL DEFAULT '[]',
    fields_json     TEXT NOT NULL DEFAULT '[]',
    conditions_json TEXT NOT NULL DEFAULT '[]',
    open_issues_json TEXT NOT NULL DEFAULT '[]',
    audits          INTEGER NOT NULL DEFAULT 0,
    audit_errors    INTEGER NOT NULL DEFAULT 0,
    summary         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS records_saved_at ON records (saved_at);
"""


def default_db_path() -> Path:
    """Where the database lives. Overridable for tests; the app needs no config."""
    return Path(os.environ.get("ASHA_DB_PATH", DEFAULT_DB_PATH))


def _now() -> str:
    return datetime.now(UTC).isoformat()


class Store:
    """A thin, explicit wrapper. No ORM, no migration framework, no magic."""

    def __init__(self, path: str | Path | None = None) -> None:
        self.path = Path(path) if path is not None else default_db_path()
        self._initialised = False

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        try:
            if not self._initialised:
                connection.executescript(SCHEMA)
                # Databases created before summaries existed get the column added
                # in place; no migration framework, one ALTER TABLE.
                columns = {
                    row["name"]
                    for row in connection.execute("PRAGMA table_info(records)")
                }
                if "summary" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN summary TEXT NOT NULL DEFAULT ''"
                    )
                if "conditions_json" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN conditions_json TEXT NOT NULL DEFAULT '[]'"
                    )
                if "open_issues_json" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN open_issues_json TEXT NOT NULL DEFAULT '[]'"
                    )
                if "audits" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN audits INTEGER NOT NULL DEFAULT 0"
                    )
                if "audit_errors" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN audit_errors INTEGER NOT NULL DEFAULT 0"
                    )
                self._initialised = True
            yield connection
            connection.commit()
        finally:
            connection.close()

    def save(self, record: dict[str, Any]) -> bool:
        """Insert a record. Returns False when the id was already stored.

        The insert is the conflict check. A SELECT-then-INSERT let two concurrent
        syncs of the same browser id both pass the check; the loser then hit the
        UNIQUE constraint and returned 500. INSERT OR IGNORE is atomic.
        """
        with self.connect() as connection:
            cursor = connection.execute(
                """
                INSERT OR IGNORE INTO records (
                    id, saved_at, received_at, visit_kind, transcript, lang, noise_level,
                    asr_confidence, corrections, readbacks, duration_ms, alerts_json,
                    fields_json, conditions_json, open_issues_json, audits, audit_errors,
                    summary
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["saved_at"],
                    _now(),
                    record.get("visit_kind", "general"),
                    record.get("transcript", ""),
                    record.get("lang", "hinglish"),
                    record.get("noise_level", "low"),
                    record.get("asr_confidence"),
                    int(record.get("corrections", 0)),
                    int(record.get("readbacks", 0)),
                    record.get("duration_ms"),
                    json.dumps(record.get("alerts", []), ensure_ascii=False),
                    json.dumps(record.get("fields", []), ensure_ascii=False),
                    json.dumps(record.get("conditions_active", []), ensure_ascii=False),
                    json.dumps(record.get("open_issues", []), ensure_ascii=False, default=str),
                    int((record.get("stats") or {}).get("audits", 0)),
                    int((record.get("stats") or {}).get("audit_errors", 0)),
                    record.get("summary", ""),
                ),
            )
            return cursor.rowcount > 0

    def update(
        self,
        record_id: str,
        *,
        fields: list[dict[str, Any]] | None = None,
        summary: str | None = None,
        corrections: int | None = None,
        conditions_active: list[str] | None = None,
        open_issues: list[dict[str, Any]] | None = None,
    ) -> bool:
        """Edit a stored record in place. False when the id is unknown.

        Only the parts the worker actually changed are written; the transcript and
        the original timings stay as they were recorded.
        """
        assignments: list[str] = []
        values: list[Any] = []
        if fields is not None:
            assignments.append("fields_json = ?")
            values.append(json.dumps(fields, ensure_ascii=False))
        if summary is not None:
            assignments.append("summary = ?")
            values.append(summary)
        if corrections is not None:
            assignments.append("corrections = ?")
            values.append(int(corrections))
        if conditions_active is not None:
            assignments.append("conditions_json = ?")
            values.append(json.dumps(conditions_active, ensure_ascii=False))
        if open_issues is not None:
            assignments.append("open_issues_json = ?")
            values.append(json.dumps(open_issues, ensure_ascii=False, default=str))
        if not assignments:
            return True

        with self.connect() as connection:
            existing = connection.execute(
                "SELECT 1 FROM records WHERE id = ?", (record_id,)
            ).fetchone()
            if existing is None:
                return False
            values.append(record_id)
            connection.execute(
                f"UPDATE records SET {', '.join(assignments)} WHERE id = ?", values
            )
            return True

    def records(self, limit: int = 200) -> list[dict[str, Any]]:
        with self.connect() as connection:
            rows = connection.execute(
                "SELECT * FROM records ORDER BY saved_at DESC, id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._to_dict(row) for row in rows]

    def metrics(self) -> dict[str, Any]:
        """Totals computed from the rows themselves, never incremented counters."""
        records = self.records(limit=100_000)
        fields = [field for record in records for field in record["fields"]]
        durations = [r["duration_ms"] for r in records if r.get("duration_ms") is not None]

        return {
            "records": len(records),
            "fields": len(fields),
            "fields_auto_accepted": sum(
                1
                for field in fields
                if field.get("status") == "green" and not field.get("corrected")
            ),
            "fields_readback": sum(int(r.get("readbacks", 0)) for r in records),
            "corrections": sum(int(r.get("corrections", 0)) for r in records),
            "visits_with_danger": sum(1 for r in records if r["alerts"]),
            "median_seconds": (
                round(statistics.median(durations) / 1000, 1) if durations else None
            ),
        }

    @staticmethod
    def _to_dict(row: sqlite3.Row) -> dict[str, Any]:
        record = dict(row)
        record["alerts"] = json.loads(record.pop("alerts_json") or "[]")
        record["fields"] = json.loads(record.pop("fields_json") or "[]")
        record["conditions_active"] = json.loads(record.pop("conditions_json") or "[]")
        record["open_issues"] = json.loads(record.pop("open_issues_json") or "[]")
        record["stats"] = {
            "audits": int(record.pop("audits") or 0),
            "audit_errors": int(record.pop("audit_errors") or 0),
        }
        return record
