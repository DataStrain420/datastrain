import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import (
    create_access_token,
    get_current_user,
    get_optional_user,
    hash_password,
    verify_password,
)
from app.config import settings
from app.database import get_db
import json
import re

from app.models import ActivityLog, Batch, EarlyAccessSignup, PasswordResetToken, Review, ReviewStatus, User, UserFollow
from app.schemas.users import (
    EmblemResponse,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    ReviewSummary,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserPublicResponse,
    UserResponse,
    UserUpdate,
    UsernameChange,
)
from app.routers.early_access import account_has_access, find_invite
from app.services.email import send_password_reset_email
from app.services.notify import notify_new_signup
from app.services.emblems import get_all_emblems_with_status
from app.services.ranks import get_progression, maybe_promote

router = APIRouter(prefix="/users", tags=["users"])


@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(
    data: UserCreate,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    # During early access, accounts can only be made from a create-account
    # link the owner sent after approving someone (/register?invite=...).
    # The account gets the email the link was made for. Admins can always
    # sign up, so the owner can't lock themselves out.
    if settings.INVITE_ONLY_SIGNUP and data.email.strip().lower() not in settings.admin_email_list:
        invite = await find_invite(db, data.invite or "")
        if invite is None:
            raise HTTPException(
                status_code=403,
                detail="DataStrain is invite-only for now. Request access on the home page "
                "and we'll email you a link to create your account.",
            )
        data.email = invite.email

    data.email = data.email.strip().lower()

    # Check uniqueness, and say which one clashes: someone opening their
    # create-account link a second time needs "sign in", not "pick a name".
    email_taken = await db.scalar(select(User.id).where(func.lower(User.email) == data.email))
    if email_taken is not None:
        raise HTTPException(
            status_code=409,
            detail="There's already an account for this email. Sign in instead, "
            "or use \"Forgot password?\" if you can't remember your password.",
        )
    name_taken = await db.scalar(select(User.id).where(User.username == data.username))
    if name_taken is not None:
        raise HTTPException(status_code=409, detail="That username is taken. Please choose another.")

    user = User(
        username=data.username,
        email=data.email,
        password_hash=hash_password(data.password),
        is_verified=data.is_verified,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    # During early access a new account waits for the owner to switch it on
    # in /admin/early-access, so put it on that list (once) and ping them.
    email = (user.email or "").strip().lower()
    if email and not await account_has_access(db, email):
        listed = await db.scalar(
            select(EarlyAccessSignup.id).where(EarlyAccessSignup.email == email)
        )
        if listed is None:
            db.add(EarlyAccessSignup(email=email, source="account"))
            background.add_task(notify_new_signup, email, "account")

    token = create_access_token({"sub": str(user.id)})
    resp = UserResponse.model_validate(user)
    resp.is_admin = _is_admin(user)
    return TokenResponse(
        access_token=token,
        user=resp,
    )


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLogin, db: AsyncSession = Depends(get_db)):
    # Phones often capitalise the first letter or add a trailing space, so
    # match the email without regard to case or surrounding spaces.
    email = data.email.strip().lower()
    result = await db.execute(select(User).where(func.lower(User.email) == email))
    user = result.scalars().first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token = create_access_token({"sub": str(user.id)})
    resp = UserResponse.model_validate(user)
    resp.is_admin = _is_admin(user)
    return TokenResponse(
        access_token=token,
        user=resp,
    )


# ─── Forgotten password ──────────────────────────────────────────────────────

RESET_TOKEN_MINUTES = 60
RESET_MAX_PER_HOUR = 3
RESET_REQUESTED_MESSAGE = (
    "If an account uses that email, we've sent a link to reset its password. "
    "Check your inbox (and spam folder)."
)


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _utcnow() -> datetime:
    # DateTime columns are naive UTC throughout the schema.
    return datetime.now(timezone.utc).replace(tzinfo=None)


@router.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Email a one-time reset link. Always answers the same way, so the
    form can't be used to find out which emails have accounts."""
    email = data.email.strip()
    result = await db.execute(select(User).where(func.lower(User.email) == email.lower()))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        return {"detail": RESET_REQUESTED_MESSAGE}

    now = _utcnow()
    recent = await db.scalar(
        select(func.count(PasswordResetToken.id)).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.created_at >= now - timedelta(hours=1),
        )
    )
    if (recent or 0) >= RESET_MAX_PER_HOUR:
        return {"detail": RESET_REQUESTED_MESSAGE}

    token = secrets.token_urlsafe(32)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=_hash_reset_token(token),
            expires_at=now + timedelta(minutes=RESET_TOKEN_MINUTES),
            created_at=now,
        )
    )
    await db.flush()

    reset_url = settings.SITE_URL.rstrip("/") + "/reset-password?token=" + token
    # Sent after the response, so a known email doesn't answer slower.
    background.add_task(
        send_password_reset_email, user.email, user.username, reset_url, RESET_TOKEN_MINUTES
    )
    return {"detail": RESET_REQUESTED_MESSAGE}


@router.post("/reset-password")
async def reset_password(data: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Set a new password with a token from a reset email. The token works
    once; using it also cancels any other outstanding links for the account."""
    now = _utcnow()
    result = await db.execute(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == _hash_reset_token(data.token)
        )
    )
    reset = result.scalar_one_or_none()
    if reset is None or reset.used_at is not None or reset.expires_at < now:
        raise HTTPException(
            status_code=400,
            detail="This reset link is invalid or has expired. Please request a new one.",
        )

    user = await db.get(User, reset.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=400,
            detail="This reset link is invalid or has expired. Please request a new one.",
        )

    user.password_hash = hash_password(data.password)
    await db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    await db.flush()
    return {"detail": "Your password has been changed. You can now sign in."}


def _is_admin(user: User) -> bool:
    return (user.email or "").lower() in settings.admin_email_list


# ─── Display name changes ────────────────────────────────────────────────────

USERNAME_CHANGE_DAYS = 30
USERNAME_CHANGE_ACTION = "username_changed"
_USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 _.\-]*$")


async def _last_username_change(user: User, db: AsyncSession) -> datetime | None:
    return await db.scalar(
        select(func.max(ActivityLog.created_at)).where(
            ActivityLog.actor_id == user.id,
            ActivityLog.action == USERNAME_CHANGE_ACTION,
        )
    )


async def _username_change_available_at(user: User, db: AsyncSession) -> datetime | None:
    """When this user may next change their name, or None if they can now.
    Admins are never limited."""
    if _is_admin(user):
        return None
    last = await _last_username_change(user, db)
    if last is None:
        return None
    available = last + timedelta(days=USERNAME_CHANGE_DAYS)
    return available if available > _utcnow() else None


async def _me_response(user: User, db: AsyncSession) -> UserResponse:
    emblem_dicts = await get_all_emblems_with_status(user, db)
    resp = UserResponse.model_validate(user)
    resp.emblems = [EmblemResponse(**e) for e in emblem_dicts]
    progression = get_progression(user)
    resp.current_status_threshold = progression["current_status_threshold"]
    resp.next_status = progression["next_status"]
    resp.next_status_label = progression["next_status_label"]
    resp.next_status_threshold = progression["next_status_threshold"]
    resp.is_admin = _is_admin(user)
    resp.username_change_available_at = await _username_change_available_at(user, db)
    return resp


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Lazy backfill — promote any user whose kudos already exceed their stored
    # tier (covers seeded accounts and any kudos awarded before the ranks
    # service existed). Never demotes.
    if maybe_promote(current_user):
        await db.flush()
        await db.refresh(current_user)

    return await _me_response(current_user, db)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if data.bio is not None:
        current_user.bio = data.bio
    if data.slogan is not None:
        current_user.slogan = data.slogan
    if data.avatar_url is not None:
        current_user.avatar_url = data.avatar_url
    if data.pinned_strain_id is not None:
        current_user.pinned_strain_id = data.pinned_strain_id
    # Privacy toggles
    for field in ("show_bio", "show_conditions", "show_reviews", "show_library", "show_followers", "show_kudos", "show_effects"):
        val = getattr(data, field, None)
        if val is not None:
            setattr(current_user, field, val)
    await db.flush()
    await db.refresh(current_user)
    return await _me_response(current_user, db)


@router.get("/username-available")
async def username_available(
    name: str = Query(..., max_length=60),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Signed-in check used by the Edit Profile name field before it asks
    "are you sure", so a taken name doesn't cost a confirmation."""
    wanted = " ".join(name.split()).lower()
    taken = await db.scalar(
        select(User.id).where(func.lower(User.username) == wanted, User.id != current_user.id)
    )
    return {"available": taken is None}


@router.put("/me/username", response_model=UserResponse)
async def change_username(
    data: UsernameChange,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change the account's display name. Limited to once every 30 days
    (admins are exempt). Each change is kept in activity_logs, which is also
    where the limit is read from, so no new column is needed."""
    new_name = " ".join(data.username.split())
    if not 3 <= len(new_name) <= 30:
        raise HTTPException(status_code=400, detail="Your name must be 3 to 30 characters long.")
    if not _USERNAME_RE.match(new_name):
        raise HTTPException(
            status_code=400,
            detail="Use letters, numbers, spaces, dots, dashes or underscores.",
        )
    if new_name == current_user.username:
        raise HTTPException(status_code=400, detail="That's already your name.")

    available_at = await _username_change_available_at(current_user, db)
    if available_at is not None:
        raise HTTPException(
            status_code=429,
            detail=(
                f"You can change your name once every {USERNAME_CHANGE_DAYS} days. "
                f"You can change it again on {available_at.day} {available_at:%B %Y}."
            ),
        )

    taken = await db.scalar(
        select(User.id).where(
            func.lower(User.username) == new_name.lower(), User.id != current_user.id
        )
    )
    if taken:
        raise HTTPException(status_code=409, detail="That name is already taken.")

    old_name = current_user.username
    current_user.username = new_name
    db.add(
        ActivityLog(
            actor_id=current_user.id,
            action=USERNAME_CHANGE_ACTION,
            entity_type="user",
            entity_id=current_user.id,
            detail=json.dumps({"from": old_name, "to": new_name}),
            created_at=_utcnow(),
        )
    )
    await db.flush()
    await db.refresh(current_user)
    return await _me_response(current_user, db)


@router.post("/me/avatar", response_model=UserResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload an image file as profile avatar."""
    from app.services.image_service import save_upload

    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    url = await save_upload(file)
    current_user.avatar_url = url
    await db.flush()
    await db.refresh(current_user)
    return await _me_response(current_user, db)


@router.get("/{username}", response_model=UserPublicResponse)
async def get_public_profile(
    username: str,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    from sqlalchemy.orm import selectinload

    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Compute emblems
    emblem_dicts = await get_all_emblems_with_status(user, db)

    # Check if current user is following this profile
    is_following = False
    if current_user and current_user.id != user.id:
        follow_result = await db.execute(
            select(UserFollow).where(
                UserFollow.follower_id == current_user.id,
                UserFollow.following_id == user.id,
            )
        )
        is_following = follow_result.scalar_one_or_none() is not None

    resp = UserPublicResponse(
        id=user.id,
        username=user.username,
        bio=user.bio if user.show_bio else None,
        slogan=user.slogan,
        avatar_url=user.avatar_url,
        pinned_strain_id=user.pinned_strain_id,
        community_status=user.community_status,
        kudos_points=user.kudos_points if user.show_kudos else None,
        follower_count=user.follower_count if user.show_followers else None,
        review_count=user.review_count if user.show_reviews else None,
        created_at=user.created_at,
        is_following=is_following,
    )
    resp.emblems = [EmblemResponse(**e) for e in emblem_dicts]

    # Load reviews if public
    if user.show_reviews:
        rev_result = await db.execute(
            select(Review)
            .options(
                selectinload(Review.batch).selectinload(Batch.strain),
                selectinload(Review.batch).selectinload(Batch.grower),
                selectinload(Review.condition_ratings),
            )
            .where(Review.user_id == user.id, Review.status == ReviewStatus.APPROVED.value)
            .order_by(Review.created_at.desc())
            .limit(20)
        )
        reviews = rev_result.scalars().unique().all()
        resp.reviews = [
            ReviewSummary(
                id=r.id,
                batch_id=r.batch_id,
                strain_name=r.batch.strain.name if r.batch and r.batch.strain else None,
                batch_number=r.batch.batch_number if r.batch else None,
                grower_name=r.batch.grower.name if r.batch and r.batch.grower else None,
                grower_id=r.batch.grower.id if r.batch and r.batch.grower else None,
                strain_id=r.batch.strain.id if r.batch and r.batch.strain else None,
                appearance_rating=r.appearance_rating,
                aroma_rating=r.aroma_rating,
                moisture_rating=r.moisture_rating,
                flavour_rating=r.flavour_rating,
                effect_rating=r.effect_rating,
                written_narrative=r.written_narrative,
                photo_product_url=r.photo_product_url,
                photo_closeup_url=r.photo_closeup_url,
                photo_packaging_url=r.photo_packaging_url,
                effects=json.loads(r.effects) if r.effects else None,
                flavours=json.loads(r.flavours) if r.flavours else None,
                condition_ratings=[
                    {"condition_name": cr.condition_name, "efficacy_rating": cr.efficacy_rating}
                    # Both must be on: this review's "make public" tick and
                    # the profile-wide "show conditions" setting.
                    for cr in (
                        r.condition_ratings
                        if r.conditions_public and user.show_conditions
                        else []
                    )
                ],
                helpful_votes=r.helpful_votes,
                created_at=r.created_at,
            )
            for r in reviews
        ]

    return resp


@router.post("/{user_id}/follow", status_code=201)
async def follow_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself")

    target = await db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = await db.execute(
        select(UserFollow).where(
            UserFollow.follower_id == current_user.id,
            UserFollow.following_id == user_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Already following")

    follow = UserFollow(follower_id=current_user.id, following_id=user_id)
    db.add(follow)
    current_user.following_count += 1
    target.follower_count += 1
    await db.flush()
    return {"detail": "Followed"}


@router.delete("/{user_id}/follow")
async def unfollow_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserFollow).where(
            UserFollow.follower_id == current_user.id,
            UserFollow.following_id == user_id,
        )
    )
    follow = result.scalar_one_or_none()
    if not follow:
        raise HTTPException(status_code=404, detail="Not following this user")

    target = await db.get(User, user_id)
    await db.delete(follow)
    current_user.following_count = max(0, current_user.following_count - 1)
    if target:
        target.follower_count = max(0, target.follower_count - 1)
    await db.flush()
    return {"detail": "Unfollowed"}
