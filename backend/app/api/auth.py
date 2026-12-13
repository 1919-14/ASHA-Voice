"""Account endpoints: register, sign in, current user, sign out.

These are the only endpoints that issue a session. Records endpoints read the
Bearer token and scope every row to that user.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app import auth
from app.schemas import (
    AuthLoginRequest,
    AuthRegisterRequest,
    AuthResetRequest,
    AuthResetResponse,
    AuthResponse,
    UserOut,
)
from app.storage import Store

router = APIRouter(tags=["auth"])

_store = Store()


def get_auth_store() -> Store:
    return _store


@router.post("/auth/register", response_model=AuthResponse)
def register(
    payload: AuthRegisterRequest,
    store: Annotated[Store, Depends(get_auth_store)],
) -> AuthResponse:
    if not auth.valid_email(payload.email):
        raise HTTPException(status_code=422, detail="Enter a valid email address")
    created = auth.create_user(payload.email, payload.password, store)
    if created is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    account, recovery_code = created
    store.log_activity(account["id"], "account_created", "New account")
    signed_in = auth.login(payload.email, payload.password, store)
    if signed_in is None:
        raise HTTPException(status_code=500, detail="Account created but sign-in failed")
    token, user = signed_in
    store.log_activity(user["id"], "login", "First sign-in")
    return AuthResponse(
        token=token,
        user=UserOut.model_validate(user),
        recovery_code=recovery_code,
    )


@router.post("/auth/reset", response_model=AuthResetResponse)
def reset(
    payload: AuthResetRequest,
    store: Annotated[Store, Depends(get_auth_store)],
) -> AuthResetResponse:
    """Set a new password with the account's recovery code.

    Every session is dropped, so the new password is the only way in everywhere.
    The same 401 answers an unknown email and a wrong code.
    """
    changed = auth.reset_with_recovery(
        payload.email, payload.recovery_code, payload.new_password, store
    )
    if changed is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or recovery code is incorrect",
        )
    user, recovery_code = changed
    store.log_activity(user["id"], "password_reset", "Password reset with recovery code")
    return AuthResetResponse(
        user=UserOut.model_validate(user),
        recovery_code=recovery_code,
    )


@router.post("/auth/login", response_model=AuthResponse)
def login(
    payload: AuthLoginRequest,
    store: Annotated[Store, Depends(get_auth_store)],
) -> AuthResponse:
    signed_in = auth.login(payload.email, payload.password, store)
    if signed_in is None:
        # Deliberately the same message for an unknown email and a wrong password.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect",
        )
    token, user = signed_in
    store.log_activity(user["id"], "login", "Signed in")
    return AuthResponse(token=token, user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def me(
    user: Annotated[dict | None, Depends(auth.require_user)],
) -> UserOut:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return UserOut.model_validate(auth.public_user(user))


@router.post("/auth/logout")
def logout(
    store: Annotated[Store, Depends(get_auth_store)],
    user: Annotated[dict | None, Depends(auth.require_user)],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if user is not None:
        store.log_activity(user["id"], "logout", "Signed out")
    auth.logout(token, store)
    return {"ok": True}
