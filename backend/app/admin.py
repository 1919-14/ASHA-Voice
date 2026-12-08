"""Admin-only access for the live demo owner.

The admin account is deliberately separate from worker accounts:

* credentials come from `ASHA_ADMIN_EMAIL` / `ASHA_ADMIN_PASSWORD` environment
  variables, never from the users table;
* admin sessions live in their own table and are stored only as SHA-256 digests;
* admin endpoints return account metadata and activity counts only. RCH IDs,
  precise locations, transcripts and patient names are never selected.

If the environment variables are missing, the admin API is disabled. That is the
safe default for a local checkout and for tests.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Header, HTTPException, status

from app.storage import Store

ADMIN_EMAIL_ENV = "ASHA_ADMIN_EMAIL"
ADMIN_PASSWORD_ENV = "ASHA_ADMIN_PASSWORD"
ADMIN_SESSION_HOURS = 12

_store = Store()


def _now() -> datetime:
    return datetime.now(UTC)


def admin_email() -> str:
    return os.environ.get(ADMIN_EMAIL_ENV, "").strip().lower()


def admin_password() -> str:
    return os.environ.get(ADMIN_PASSWORD_ENV, "")


def configured() -> bool:
    return bool(admin_email() and admin_password())


def verify_credentials(email: str, password: str) -> bool:
    """Constant-time comparison even when one side is unset."""
    expected_email = admin_email()
    expected_password = admin_password()
    email_ok = hmac.compare_digest(
        email.strip().lower().encode("utf-8"), expected_email.encode("utf-8")
    )
    password_ok = hmac.compare_digest(
        password.encode("utf-8"), expected_password.encode("utf-8")
    )
    return email_ok and password_ok


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_session(store: Store | None = None) -> str:
    """Create an admin session and return its one-time token."""
    target = store or _store
    token = secrets.token_urlsafe(32)
    target.create_admin_session(
        token_hash=token_digest(token),
        created_at=_now().isoformat(),
        expires_at=(_now() + timedelta(hours=ADMIN_SESSION_HOURS)).isoformat(),
    )
    return token


def require_admin(authorization: str | None = Header(default=None)) -> None:
    if not configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin access is not configured on this server",
        )
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if token and _store.admin_session_valid(token_digest(token)):
        return
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Admin sign-in required",
        headers={"WWW-Authenticate": "Bearer"},
    )


def logout(token: str | None) -> None:
    if token:
        _store.delete_admin_session(token_digest(token))
