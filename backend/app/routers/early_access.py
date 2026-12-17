import hashlib
import re
import secrets

from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin, get_current_user
from app.config import settings
from app.database import get_db
from app.models import EarlyAccessDenial, EarlyAccessPass, EarlyAccessSignup, User
from app.services.email import send_access_on_email, send_invite_email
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
    # Whether a DataStrain account exists with this email.
    has_account: bool = False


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
    accounts = {
        (u.email or "").lower(): u
        for u in await db.scalars(select(User))
        if u.email
    }
    denials = {d.email: d for d in await db.scalars(select(EarlyAccessDenial))}

    def status(email: str) -> dict:
        d = denials.get(email)
        if d is not None:
            return {"access": "denied", "approved_at": None, "last_used_at": None}
        p = passes.get(email)
        if p is None:
            return {"has_account": email in accounts}
        return {
            "has_account": email in accounts,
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
        # Accounts made before sign-ups were added to this list automatically.
        # Admins always have access, so they aren't requests.
        listed = all_signups | set(passes) | set(settings.admin_email_list)
        for email, u in sorted(accounts.items(), key=lambda kv: kv[1].id, reverse=True):
            if email not in listed:
                out.append(
                    EarlyAccessSignupResponse(
                        email=email, source="account", created_at=u.created_at, **status(email)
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
    # Email them the create-account link (or "you're in" if they already
    # have an account). Off = the admin sends the link themselves.
    send_email: bool = True

    @field_validator("email")
    @classmethod
    def _valid_email(cls, v: str) -> str:
        return _normalize_email(v)


class ApproveResponse(BaseModel):
    ok: bool
    email: str
    has_account: bool
    # Only for people without an account yet: the secret part of their
    # create-account link (/register?invite=...). Shown once; approving
    # again makes a new one and the old link stops working.
    invite_token: str | None = None
    # Whether an email is on its way (needs RESEND_API_KEY on the backend).
    emailed: bool = False


def hash_invite_token(token: str) -> str:
    return "invite:" + hashlib.sha256(token.encode()).hexdigest()


def invite_url(token: str) -> str:
    return f"{settings.SITE_URL.rstrip('/')}/register?invite={token}"


@router.post("/approve", response_model=ApproveResponse)
async def approve_early_access(
    body: ApproveRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Admin-only: let this person in. If they have no account yet, they get
    a create-account link (/register?invite=...), which is the only way to
    make an account during early access. Approving again lifts a revoke or
    a denial and, for someone without an account, makes a fresh link.

    Approvals live in early_access_passes (one row per email). Its
    password_hash column dates from when approval meant a personal access
    password; it now holds the SHA-256 of the current invite token (prefixed
    "invite:"), because startup create_all can't add or rename columns."""
    has_account = (
        await db.scalar(select(User.id).where(func.lower(User.email) == body.email))
    ) is not None
    token = None if has_account else secrets.token_urlsafe(24)
    token_hash = hash_invite_token(token) if token else None

    existing = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == body.email))
    if existing is None:
        db.add(
            EarlyAccessPass(
                email=body.email,
                password_hash=token_hash or hash_invite_token(secrets.token_urlsafe(24)),
            )
        )
    else:
        if token_hash:
            existing.password_hash = token_hash
        if existing.revoked_at is not None:
            existing.revoked_at = None
            existing.created_at = _now()
    # Approving someone who was denied earlier reverses the denial.
    await db.execute(delete(EarlyAccessDenial).where(EarlyAccessDenial.email == body.email))
    try:
        await db.commit()
    except IntegrityError:
        # Approved twice at once; the other request won and holds the link.
        await db.rollback()
        raise HTTPException(status_code=409, detail="Approved twice at once. Please try again.")

    emailed = False
    if body.send_email:
        if token:
            background.add_task(send_invite_email, body.email, invite_url(token))
        else:
            background.add_task(send_access_on_email, body.email)
        emailed = bool(settings.RESEND_API_KEY)
    return ApproveResponse(
        ok=True, email=body.email, has_account=has_account, invite_token=token, emailed=emailed
    )


class InviteInfo(BaseModel):
    email: str


async def find_invite(db: AsyncSession, token: str) -> EarlyAccessPass | None:
    """The approval this create-account link belongs to, if it still works."""
    if not token:
        return None
    p = await db.scalar(
        select(EarlyAccessPass).where(EarlyAccessPass.password_hash == hash_invite_token(token))
    )
    if p is None or p.revoked_at is not None:
        return None
    denied = await db.scalar(select(EarlyAccessDenial.id).where(EarlyAccessDenial.email == p.email))
    return None if denied is not None else p


@router.get("/invite/{token}", response_model=InviteInfo)
async def get_invite(token: str, db: AsyncSession = Depends(get_db)):
    """Public: the email a create-account link is for, so the sign-up form
    can fill it in. 404 if the link is wrong, replaced, or switched off."""
    p = await find_invite(db, token)
    if p is None:
        raise HTTPException(status_code=404, detail="This invite link isn't valid any more")
    return InviteInfo(email=p.email)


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
    """Admin-only: turn off an approved account's access. They're signed
    out of the site the next time they open it."""
    p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == body.email))
    if p is None:
        raise HTTPException(status_code=404, detail="That email isn't approved")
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
    person; they just never get in. If they were approved, that's turned
    off. Approve them later to reverse this."""
    known = await db.scalar(
        select(EarlyAccessSignup.id).where(EarlyAccessSignup.email == body.email)
    ) or await db.scalar(select(User.id).where(func.lower(User.email) == body.email))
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


async def account_has_access(db: AsyncSession, email: str | None) -> bool:
    """True if this account may use the site during early access: admins
    always, everyone else once approved and not revoked or denied."""
    email = (email or "").strip().lower()
    if not email:
        return False
    if email in settings.admin_email_list:
        return True
    p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == email))
    if p is None or p.revoked_at is not None:
        return False
    denied = await db.scalar(select(EarlyAccessDenial.id).where(EarlyAccessDenial.email == email))
    return denied is None


class MyAccessResponse(BaseModel):
    email: str
    access: bool


@router.get("/me", response_model=MyAccessResponse)
async def my_early_access(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The signed-in account's early-access status. The frontend's
    /api/preview-login route calls this with the person's own token before
    it lets them past the site's gate, and again each time they open the
    site, so turning someone off takes effect on their next visit."""
    email = (current_user.email or "").lower()
    ok = await account_has_access(db, email)
    if ok:
        p = await db.scalar(select(EarlyAccessPass).where(EarlyAccessPass.email == email))
        if p is not None:
            p.last_used_at = _now()
            await db.commit()
    return MyAccessResponse(email=email, access=ok)
