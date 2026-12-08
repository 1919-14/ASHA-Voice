"""Admin sign-in and read-only overview endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app import admin as admin_auth
from app.schemas import (
    AdminAuthResponse,
    AdminLoginRequest,
    AdminOverview,
)
from app.storage import Store

router = APIRouter(tags=["admin"], prefix="/admin")

_store = Store()


def get_admin_store() -> Store:
    return _store


@router.post("/login", response_model=AdminAuthResponse)
def login(payload: AdminLoginRequest) -> AdminAuthResponse:
    if not admin_auth.configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin access is not configured on this server",
        )
    if not admin_auth.verify_credentials(payload.email, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin email or password is incorrect",
        )
    token = admin_auth.new_session()
    return AdminAuthResponse(token=token, email=admin_auth.admin_email())


@router.get("/overview", response_model=AdminOverview)
def overview(
    _admin: Annotated[None, Depends(admin_auth.require_admin)],
    store: Annotated[Store, Depends(get_admin_store)],
) -> AdminOverview:
    return AdminOverview.model_validate(store.admin_overview())


@router.post("/logout")
def logout(
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    admin_auth.logout(token)
    return {"ok": True}
