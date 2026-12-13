"""Real server accounts: scrypt password hashes and opaque session tokens (WF-E3).

No third-party identity provider and no key at startup. A password is never stored
or logged; only a random-salt scrypt hash is kept. A session token is returned once
to the browser and stored server-side only as a SHA-256 digest.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Header, HTTPException, status

from app.storage import Store

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PASSWORD_MIN = 8
PASSWORD_MAX = 128
SESSION_DAYS = 30
# Recovery codes are typed from a phone: no 0/O, 1/I or similar look-alikes.
RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
RECOVERY_LENGTH = 8
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1

_store = Store()


def _now() -> datetime:
    return datetime.now(UTC)


def normalise_email(email: str) -> str:
    return email.strip().lower()


def valid_email(email: str) -> bool:
    return bool(EMAIL_RE.match(email)) and len(email) <= 254


def hash_password(password: str, salt: bytes | None = None) -> str:
    """Return `salt_b64$hash_b64`; never the password itself."""
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=32,
    )
    return f"{base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, expected_b64 = stored.split("$", 1)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(expected_b64)
    except (ValueError, TypeError):
        return False
    actual = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=32,
    )
    return hmac.compare_digest(actual, expected)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def session_expiry() -> str:
    return (_now() + timedelta(days=SESSION_DAYS)).isoformat()


def new_recovery_code() -> str:
    """A one-time, easy-to-type code, shown as XXXX-XXXX."""
    raw = "".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(RECOVERY_LENGTH))
    return f"{raw[:4]}-{raw[4:]}"


def normalise_recovery(code: str) -> str:
    """Accept the code with or without the dash, spaces or lower case."""
    return re.sub(r"[^A-Z0-9]", "", code.strip().upper())


def create_user(email: str, password: str, store: Store | None = None):
    """Create a user, or return None when the email already exists.

    Returns `(user, recovery_code)`. The plain code is never stored; only a
    scrypt hash is kept, so a lost code cannot be read back from the database.
    """
    target = store or _store
    user_id = f"user_{uuid.uuid4().hex}"
    recovery_code = new_recovery_code()
    created = target.create_user(
        user_id=user_id,
        email=normalise_email(email),
        password_hash=hash_password(password),
        recovery_hash=hash_password(normalise_recovery(recovery_code)),
        created_at=_now().isoformat(),
    )
    if created is None:
        return None
    return created, recovery_code


def reset_with_recovery(
    email: str, recovery_code: str, new_password: str, store: Store | None = None
):
    """Set a new password with the account's recovery code.

    Returns `(user, new_recovery_code)` or None. The code is rotated and every
    session is dropped, so the new password is the only one that works anywhere.
    """
    target = store or _store
    user = target.user_by_email(normalise_email(email))
    stored = user.get("recovery_hash") if user else None
    if user is None or not stored:
        return None
    if not verify_password(normalise_recovery(recovery_code), stored):
        return None
    new_code = new_recovery_code()
    changed = target.set_credentials(
        user["id"],
        password_hash=hash_password(new_password),
        recovery_hash=hash_password(normalise_recovery(new_code)),
    )
    if not changed:
        return None
    return public_user(user), new_code


def admin_reset_password(
    user_id: str, new_password: str, store: Store | None = None
) -> bool:
    """Let an admin unlock an account that has no recovery code.

    The old recovery code, if any, stops working: an unreadable lock is worse
    than asking the worker to ask again.
    """
    target = store or _store
    new_code = new_recovery_code()
    return target.set_credentials(
        user_id,
        password_hash=hash_password(new_password),
        recovery_hash=hash_password(normalise_recovery(new_code)),
    )


def login(email: str, password: str, store: Store | None = None):
    target = store or _store
    user = target.user_by_email(normalise_email(email))
    if user is None or not verify_password(password, user["password_hash"]):
        return None
    token = new_token()
    target.create_session(
        token_hash=token_digest(token),
        user_id=user["id"],
        expires_at=session_expiry(),
        created_at=_now().isoformat(),
    )
    return token, public_user(user)


def public_user(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "created_at": user["created_at"]}


def require_user(
    authorization: str | None = Header(default=None),
) -> dict | None:
    """Resolve a Bearer token. When ASHA_REQUIRE_AUTH is on, missing/expired is 401."""
    target = _store
    token: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    user = target.user_for_token(token_digest(token)) if token else None
    if user is not None:
        return user

    import os

    if os.environ.get("ASHA_REQUIRE_AUTH", "0") == "1":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return None


def logout(token: str | None, store: Store | None = None) -> None:
    if token:
        (store or _store).delete_session(token_digest(token))
