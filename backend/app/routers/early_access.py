import re

from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin
from app.database import get_db
from app.models import EarlyAccessSignup
from app.services.notify import notify_new_signup

# Deliberately loose: one "@", a dot in the domain, no spaces. Avoids adding
# the email-validator dependency just for a waitlist form.
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

router = APIRouter(prefix="/early-access", tags=["early-access"])


class EarlyAccessRequest(BaseModel):
    email: str = Field(max_length=320)
    source: str | None = Field(default=None, max_length=50)

    @field_validator("email")
    @classmethod
    def _valid_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not _EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address")
        return v


class EarlyAccessResponse(BaseModel):
    ok: bool


@router.post("", response_model=EarlyAccessResponse)
async def join_early_access(
    body: EarlyAccessRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Public landing-page waitlist. Idempotent: signing up twice with the
    same address succeeds without creating a duplicate row, and the response
    never reveals whether an address was already on the list."""
    email = body.email
    existing = await db.scalar(
        select(EarlyAccessSignup.id).where(EarlyAccessSignup.email == email)
    )
    if existing is None:
        db.add(EarlyAccessSignup(email=email, source=body.source))
        try:
            await db.commit()
            background.add_task(notify_new_signup, email, body.source)
        except IntegrityError:
            # Same address submitted twice at once; the other request won.
            await db.rollback()
    return EarlyAccessResponse(ok=True)


class EarlyAccessSignupResponse(BaseModel):
    email: str
    source: str | None
    created_at: datetime


@router.get("", response_model=list[EarlyAccessSignupResponse])
async def list_early_access(
    skip: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=5000),
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: the waitlist, newest first."""
    rows = await db.scalars(
        select(EarlyAccessSignup)
        .order_by(EarlyAccessSignup.created_at.desc(), EarlyAccessSignup.id.desc())
        .offset(skip)
        .limit(limit)
    )
    return [
        EarlyAccessSignupResponse(email=r.email, source=r.source, created_at=r.created_at)
        for r in rows
    ]
