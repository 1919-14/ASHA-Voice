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
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = "/data/asha.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS records (
    id              TEXT PRIMARY KEY,
    owner_id        TEXT NOT NULL DEFAULT 'legacy',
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
CREATE INDEX IF NOT EXISTS records_owner ON records (owner_id, saved_at);
CREATE TABLE IF NOT EXISTS users (
    id              TEXT PRIMARY KEY,
    email           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    recovery_hash   TEXT,
    created_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash      TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    created_at      TEXT NOT NULL,
    expires_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS activity (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id    TEXT NOT NULL,
    kind        TEXT NOT NULL,
    detail      TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_created ON activity (created_at);
CREATE INDEX IF NOT EXISTS activity_owner ON activity (owner_id, created_at);
CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash  TEXT PRIMARY KEY,
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL
);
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
                if "owner_id" not in columns:
                    connection.execute(
                        "ALTER TABLE records ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'legacy'"
                    )
                # Accounts created before password recovery existed keep working;
                # they simply have no recovery code until an admin resets them.
                user_columns = {
                    row["name"]
                    for row in connection.execute("PRAGMA table_info(users)")
                }
                if "recovery_hash" not in user_columns:
                    connection.execute("ALTER TABLE users ADD COLUMN recovery_hash TEXT")
                self._initialised = True
            yield connection
            connection.commit()
        finally:
            connection.close()

    def save(self, record: dict[str, Any], owner_id: str = "legacy") -> bool:
        """Insert a record. Returns False when the id was already stored.

        The insert is the conflict check. A SELECT-then-INSERT let two concurrent
        syncs of the same browser id both pass the check; the loser then hit the
        UNIQUE constraint and returned 500. INSERT OR IGNORE is atomic.
        """
        with self.connect() as connection:
            cursor = connection.execute(
                """
                INSERT OR IGNORE INTO records (
                    id, owner_id, saved_at, received_at, visit_kind, transcript, lang,
                    noise_level, asr_confidence, corrections, readbacks, duration_ms,
                    alerts_json, fields_json, conditions_json, open_issues_json, audits,
                    audit_errors, summary
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    owner_id,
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
        owner_id: str | None = None,
    ) -> bool:
        """Edit a stored record in place. False when the id is unknown or not owned.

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
            if owner_id is None:
                existing = connection.execute(
                    "SELECT 1 FROM records WHERE id = ?", (record_id,)
                ).fetchone()
            else:
                existing = connection.execute(
                    "SELECT 1 FROM records WHERE id = ? AND owner_id = ?",
                    (record_id, owner_id),
                ).fetchone()
            if existing is None:
                return False
            values.append(record_id)
            if owner_id is None:
                connection.execute(
                    f"UPDATE records SET {', '.join(assignments)} WHERE id = ?", values
                )
            else:
                values.append(owner_id)
                connection.execute(
                    f"UPDATE records SET {', '.join(assignments)} WHERE id = ? AND owner_id = ?",
                    values,
                )
            return True

    def records(self, limit: int = 200, owner_id: str | None = None) -> list[dict[str, Any]]:
        with self.connect() as connection:
            if owner_id is None:
                rows = connection.execute(
                    "SELECT * FROM records ORDER BY saved_at DESC, id DESC LIMIT ?",
                    (limit,),
                ).fetchall()
            else:
                rows = connection.execute(
                    """
                    SELECT * FROM records WHERE owner_id = ?
                    ORDER BY saved_at DESC, id DESC LIMIT ?
                    """,
                    (owner_id, limit),
                ).fetchall()
        return [self._to_dict(row) for row in rows]

    def metrics(self, owner_id: str | None = None) -> dict[str, Any]:
        """Totals computed from the rows themselves, never incremented counters."""
        records = self.records(limit=100_000, owner_id=owner_id)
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

    def create_user(
        self,
        *,
        user_id: str,
        email: str,
        password_hash: str,
        created_at: str,
        recovery_hash: str | None = None,
    ) -> dict[str, Any] | None:
        with self.connect() as connection:
            cursor = connection.execute(
                """
                INSERT OR IGNORE INTO users
                    (id, email, password_hash, recovery_hash, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, email, password_hash, recovery_hash, created_at),
            )
            if cursor.rowcount == 0:
                return None
            row = connection.execute(
                "SELECT * FROM users WHERE id = ?", (user_id,)
            ).fetchone()
        return dict(row) if row is not None else None

    def user_by_email(self, email: str) -> dict[str, Any] | None:
        with self.connect() as connection:
            row = connection.execute(
                "SELECT * FROM users WHERE email = ?", (email,)
            ).fetchone()
        return dict(row) if row is not None else None

    def set_credentials(
        self,
        user_id: str,
        *,
        password_hash: str,
        recovery_hash: str | None = None,
        drop_sessions: bool = True,
    ) -> bool:
        """Replace the password (and recovery code), then end every session.

        Dropping the sessions is what makes a reset reach every device: an old
        token stops working, so each phone must sign in with the new password.
        """
        with self.connect() as connection:
            assignments = ["password_hash = ?"]
            values: list[Any] = [password_hash]
            if recovery_hash is not None:
                assignments.append("recovery_hash = ?")
                values.append(recovery_hash)
            values.append(user_id)
            cursor = connection.execute(
                f"UPDATE users SET {', '.join(assignments)} WHERE id = ?", values
            )
            if cursor.rowcount == 0:
                return False
            if drop_sessions:
                connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        return True

    def delete_sessions_for_user(self, user_id: str) -> None:
        with self.connect() as connection:
            connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))

    def create_session(
        self, *, token_hash: str, user_id: str, expires_at: str, created_at: str
    ) -> None:
        with self.connect() as connection:
            connection.execute(
                """
                INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
                VALUES (?, ?, ?, ?)
                """,
                (token_hash, user_id, created_at, expires_at),
            )

    def user_for_token(self, token_hash: str) -> dict[str, Any] | None:
        with self.connect() as connection:
            row = connection.execute(
                """
                SELECT users.* FROM sessions
                JOIN users ON users.id = sessions.user_id
                WHERE sessions.token_hash = ? AND sessions.expires_at > ?
                """,
                (token_hash, _now()),
            ).fetchone()
        return dict(row) if row is not None else None

    def delete_session(self, token_hash: str) -> None:
        with self.connect() as connection:
            connection.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))

    def log_activity(self, owner_id: str, kind: str, detail: str = "") -> None:
        """Keep a small, non-clinical account event for the admin overview.

        Callers pass counts and event names only. Transcripts, names, RCH IDs and
        locations must never be written here.
        """
        with self.connect() as connection:
            connection.execute(
                """
                INSERT INTO activity (owner_id, kind, detail, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (owner_id, kind, detail, _now()),
            )

    def create_admin_session(
        self, *, token_hash: str, created_at: str, expires_at: str
    ) -> None:
        with self.connect() as connection:
            connection.execute(
                "DELETE FROM admin_sessions WHERE expires_at <= ?", (created_at,)
            )
            connection.execute(
                """
                INSERT INTO admin_sessions (token_hash, created_at, expires_at)
                VALUES (?, ?, ?)
                """,
                (token_hash, created_at, expires_at),
            )

    def admin_session_valid(self, token_hash: str) -> bool:
        with self.connect() as connection:
            row = connection.execute(
                """
                SELECT 1 FROM admin_sessions
                WHERE token_hash = ? AND expires_at > ?
                """,
                (token_hash, _now()),
            ).fetchone()
        return row is not None

    def delete_admin_session(self, token_hash: str) -> None:
        with self.connect() as connection:
            connection.execute(
                "DELETE FROM admin_sessions WHERE token_hash = ?", (token_hash,)
            )

    def admin_overview(self) -> dict[str, Any]:
        """Account metadata and activity counts for the admin dashboard.

        Deliberately selects no record payload columns: no transcript, patient
        name, RCH ID, village or location can reach this response.
        """
        now = _now()
        week_ago = (datetime.now(UTC).replace(microsecond=0) - timedelta(days=7)).isoformat()
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT
                    u.id,
                    u.email,
                    u.created_at,
                    (SELECT COUNT(*) FROM records r WHERE r.owner_id = u.id)
                        AS record_count,
                    (SELECT MAX(r.saved_at) FROM records r WHERE r.owner_id = u.id)
                        AS last_record_at,
                    (SELECT COUNT(*) FROM sessions s
                     WHERE s.user_id = u.id AND s.expires_at > ?)
                        AS active_sessions,
                    (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id)
                        AS last_session_at
                FROM users u
                ORDER BY u.created_at DESC, u.id DESC
                """,
                (now,),
            ).fetchall()
            accounts: list[dict[str, Any]] = []
            for row in rows:
                account = dict(row)
                events = connection.execute(
                    """
                    SELECT id, kind, detail, created_at FROM activity
                    WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT 6
                    """,
                    (account["id"],),
                ).fetchall()
                account["recent_events"] = [dict(event) for event in events]
                account["last_activity_at"] = max(
                    (
                        item
                        for item in (
                            account.get("last_record_at"),
                            account.get("last_session_at"),
                            events[0]["created_at"] if events else None,
                        )
                        if item
                    ),
                    default=None,
                )
                accounts.append(account)

            total_events = connection.execute(
                "SELECT COUNT(*) AS n FROM activity"
            ).fetchone()["n"]
            events_this_week = connection.execute(
                "SELECT COUNT(*) AS n FROM activity WHERE created_at >= ?",
                (week_ago,),
            ).fetchone()["n"]
            recent = connection.execute(
                """
                SELECT a.id, a.owner_id, u.email, a.kind, a.detail, a.created_at
                FROM activity a LEFT JOIN users u ON u.id = a.owner_id
                ORDER BY a.created_at DESC, a.id DESC LIMIT 20
                """
            ).fetchall()

        return {
            "generated_at": now,
            "totals": {
                "accounts": len(accounts),
                "records": sum(int(account["record_count"]) for account in accounts),
                "active_sessions": sum(
                    int(account["active_sessions"]) for account in accounts
                ),
                "events": int(total_events),
                "events_this_week": int(events_this_week),
            },
            "accounts": accounts,
            "recent_events": [dict(event) for event in recent],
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
