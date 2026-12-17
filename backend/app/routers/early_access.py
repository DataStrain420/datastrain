import re
import secrets

from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin, hash_password, verify_password
from app.database import get_db
from app.models import EarlyAccessDenial, EarlyAccessPass, EarlyAccessSignup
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


def _now() -> datetime:
    # Naive UTC, matching the DateTime columns elsewhere in the schema.
    return datetime.now(timezone.utc).replace(tzinfo=None)


# No 0/O/1/I/L so a password read out or retyped from a message is unambiguous.
_PASS_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_access_password() -> str:
    """Readable random password like K7QM-4XPA-9RTD (about 59 bits)."""
    chars = "".join(secrets.choice(_PASS_ALPHABET) for _ in range(12))
    return "-".join(chars[i : i + 4] for i in range(0, 12, 4))


def _as_generated_password(v: str) -> str | None:
    """Rewrite a typed password in the generated K7QM-4XPA-9RTD shape:
    upper case, spaces and dashes ignored. None if it can't be one."""
    chars = re.sub(r"[\s-]", "", v).upper()
    if len(chars) != 12 or any(c not in _PASS_ALPHABET for c in chars):
        return None
    return "-".join(chars[i : i + 4] for i in range(0, 12, 4))


def _normalize_email(v: str) -> str:
    v = v.strip().lower()
    if not _EMAIL_RE.match(v):
        raise ValueError("Enter a valid email address")
    return v


class EarlyAccessSignupResponse(BaseModel):
    email: str
    source: str | None
    created_at: datetime | None
    # "approved", "revoked", "denied", or None while the request is pending.
    access: str | None = None
    approved_at: datetime | None = None
    last_used_at: datetime | None = None


@router.get("", response_model=list[EarlyAccessSignupResponse])
async def list_early_access(
    skip: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=5000),
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: the waitlist, newest first, with each person's access
    status. People approved directly (never signed up) are listed first."""
    rows = list(
        await db.scalars(
            select(EarlyAccessSignup)
            .order_by(EarlyAccessSignup.created_at.desc(), EarlyAccessSignup.id.desc())
            .offset(skip)
            .limit(limit)
        )
    )
    passes = {p.email: p for p in await db.scalars(select(EarlyAccessPass))}
    denials = {d.email: d for d in await db.scalars(select(EarlyAccessDenial))}

    def status(email: str) -> dict:
        d = denials.get(email)
        if d is not None:
            return {"access": "denied", "approved_at": None, "last_used_at": None}
        p = passes.get(email)
        if p is None:
            return {}
        return {
            "access": "revoked" if p.revoked_at else "approved",
            "approved_at": p.created_at,
            "last_used_at": p.last_used_at,
        }

    out = []
    if skip == 0:
        all_signups = set(await db.scalars(select(EarlyAccessSignup.email)))
        for p in sorted(passes.values(), key=lambda p: p.id, reverse=True):
            if p.email not in all_signups:
                out.append(
                    EarlyAccessSignupResponse(
                        email=p.email, source="invited", created_at=p.created_at, **status(p.email)
                    )
                )
    for r in rows:
        out.append(
            EarlyAccessSignupResponse(
                email=r.email, source=r.source, created_at=r.created_at, **status(r.email)
            )
        )
    return out


class ApproveRequest(BaseModel):
    email: str = Field(max_length=320)
    # Leave empty to have one generated.
    password: str | None = Field(default=None, max_length=128)

    @field_validator("email")
    @classmethod
    def _valid_email(cls, v: str) -> str:
        return _normalize_email(v)

    @field_validator("password")
    @classmethod
    def _valid_password(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v


class ApproveResponse(BaseModel):
    email: str
    password: str


@router.post("/approve", response_model=ApproveResponse)
async def approve_early_access(
    body: ApproveRequest,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: give someone their own access password. Approving the
    same address again replaces their password and lifts any revoke. The
    plain password is returned once, here, and only its hash is stored."""
    password = body.password or generate_access_password()
    existing = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == body.email))
    if existing is None:
        db.add(EarlyAccessPass(email=body.email, password_hash=hash_password(password)))
    else:
        existing.password_hash = hash_password(password)
        existing.revoked_at = None
        existing.created_at = _now()
    # Approving someone who was denied earlier reverses the denial.
    await db.execute(delete(EarlyAccessDenial).where(EarlyAccessDenial.email == body.email))
    await db.commit()
    return ApproveResponse(email=body.email, password=password)


class EmailOnly(BaseModel):
    email: str = Field(max_length=320)

    @field_validator("email")
    @classmethod
    def _valid_email(cls, v: str) -> str:
        return _normalize_email(v)


@router.post("/revoke", response_model=EarlyAccessResponse)
async def revoke_early_access(
    body: EmailOnly,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: stop someone's access password from working."""
    p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == body.email))
    if p is None:
        raise HTTPException(status_code=404, detail="No access password for that email")
    p.revoked_at = _now()
    await db.commit()
    return EarlyAccessResponse(ok=True)


@router.post("/deny", response_model=EarlyAccessResponse)
async def deny_early_access(
    body: EmailOnly,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: turn down a pending request. Nothing is sent to the
    person; they just never get a password. If they already had one it
    stops working. Approve them later to reverse this."""
    known = await db.scalar(
        select(EarlyAccessSignup.id).where(EarlyAccessSignup.email == body.email)
    )
    p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == body.email))
    if known is None and p is None:
        raise HTTPException(status_code=404, detail="No request from that email")
    if p is not None and p.revoked_at is None:
        p.revoked_at = _now()
    exists = await db.scalar(
        select(EarlyAccessDenial.id).where(EarlyAccessDenial.email == body.email)
    )
    if exists is None:
        db.add(EarlyAccessDenial(email=body.email))
    try:
        await db.commit()
    except IntegrityError:
        # Denied twice at once; the other request won.
        await db.rollback()
    return EarlyAccessResponse(ok=True)


class VerifyRequest(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(max_length=128)


# Checked against when the email has no pass, so a wrong email takes as
# long as a wrong password and the timing doesn't reveal who is approved.
_DUMMY_HASH = hash_password(generate_access_password())


@router.post("/verify", response_model=EarlyAccessResponse)
async def verify_early_access(body: VerifyRequest, db: AsyncSession = Depends(get_db)):
    """Public: check an approved person's email and access password. Called
    by the frontend's preview-login route before it lets them in."""
    email = body.email.strip().lower()
    password = body.password.strip()
    p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == email))
    ok = verify_password(password, p.password_hash if p else _DUMMY_HASH)
    if not ok:
        # Generated passwords are upper-case groups like K7QM-4XPA-9RTD.
        # People often retype them in lower case or without the dashes
        # (phones lower-case by default), so accept that form as well.
        alt = _as_generated_password(password)
        if alt is not None and alt != password:
            # Checked against the dummy hash for unknown emails too, so the
            # response time doesn't reveal who has a pass.
            ok = verify_password(alt, p.password_hash if p else _DUMMY_HASH)
    if not ok or p is None or p.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    p.last_used_at = _now()
    await db.commit()
    return EarlyAccessResponse(ok=True)
