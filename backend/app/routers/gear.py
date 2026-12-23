"""Reviews of equipment (vaporisers, grinders...) and the shops selling it.

Same rules as strain reviews: a review shows straight away as "Unverified",
and only counts towards scores once an admin approves it. A listing a
patient sends in stays hidden, with its reviews, until an admin approves it.
Order comes from review scores alone; there is no paid placement.
"""

import json
import os
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import get_current_admin, get_current_user, get_optional_user
from app.config import settings
from app.database import get_db
from app.models import GearListing, GearReview, KudosEvent, KudosEventType, ReviewStatus, User
from app.schemas.gear import GearListingCreate, GearListingResponse, GearReviewResponse, Kind
from app.schemas.reviews import ReviewModerateRequest
from app.services.gear import RATING_KEYS
from app.services.image_service import save_upload
from app.services.kudos import award_kudos

router = APIRouter(prefix="/gear", tags=["gear"])

_KUDOS_REFERENCE = "gear_review"
_PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}


def _is_admin(user: User | None) -> bool:
    return bool(user) and (user.email or "").lower() in settings.admin_email_list


def _listing_response(listing: GearListing, approved: list[GearReview]) -> GearListingResponse:
    """`approved` is the listing's approved reviews, which make its scores."""
    averages: dict[str, float] = {}
    if approved:
        scores = [json.loads(r.ratings) for r in approved]
        for key in RATING_KEYS[listing.kind]:
            values = [s[key] for s in scores if key in s]
            if values:
                averages[key] = round(sum(values) / len(values), 1)
    return GearListingResponse(
        id=listing.id,
        kind=listing.kind,
        name=listing.name,
        category=listing.category,
        maker=listing.maker,
        website=listing.website,
        approved=listing.approved,
        average_rating=(
            round(sum(r.overall_rating for r in approved) / len(approved), 1) if approved else None
        ),
        rating_averages=averages,
        review_count=len(approved),
        created_at=listing.created_at,
    )


async def _with_scores(listings: list[GearListing], db: AsyncSession) -> list[GearListingResponse]:
    reviews = await db.scalars(
        select(GearReview).where(
            GearReview.listing_id.in_([x.id for x in listings]),
            GearReview.status == ReviewStatus.APPROVED.value,
        )
    )
    by_listing: dict[int, list[GearReview]] = {}
    for review in reviews:
        by_listing.setdefault(review.listing_id, []).append(review)
    return [_listing_response(x, by_listing.get(x.id, [])) for x in listings]


def _review_response(review: GearReview, *, private: bool = False) -> GearReviewResponse:
    return GearReviewResponse(
        id=review.id,
        listing_id=review.listing_id,
        listing_name=review.listing.name,
        listing_kind=review.listing.kind,
        listing_approved=review.listing.approved,
        username=review.user.username,
        avatar_url=review.user.avatar_url,
        community_status=review.user.community_status,
        overall_rating=review.overall_rating,
        ratings=json.loads(review.ratings),
        written_narrative=review.written_narrative,
        photo_url=review.photo_url,
        status=review.status,
        is_verified=review.status == ReviewStatus.APPROVED.value,
        rejection_reason=review.rejection_reason if private else None,
        created_at=review.created_at,
    )


def _review_query():
    return (
        select(GearReview)
        .options(selectinload(GearReview.user), selectinload(GearReview.listing))
        .execution_options(populate_existing=True)
    )


async def _get_listing(listing_id: int, db: AsyncSession) -> GearListing:
    listing = await db.get(GearListing, listing_id)
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    return listing


async def _find_same(data: GearListingCreate, db: AsyncSession) -> GearListing | None:
    """The same thing already listed, whatever capitals were typed. Equipment
    with a different maker is different; a maker left blank matches any."""
    rows = await db.scalars(
        select(GearListing)
        .where(
            GearListing.kind == data.kind,
            func.lower(GearListing.name) == data.name.lower(),
        )
        .order_by(GearListing.approved.desc(), GearListing.id)
    )
    for row in rows:
        if not row.maker or not data.maker or row.maker.lower() == data.maker.lower():
            return row
    return None


# ── Listings ─────────────────────────────────────────────────────────────────


@router.get("/listings", response_model=list[GearListingResponse])
async def list_listings(
    kind: Kind,
    category: str | None = None,
    sort: Literal["top-rated", "most-reviewed", "newest", "name"] = "top-rated",
    db: AsyncSession = Depends(get_db),
):
    query = select(GearListing).where(GearListing.kind == kind, GearListing.approved.is_(True))
    if category:
        query = query.where(GearListing.category == category)
    listings = list(await db.scalars(query.order_by(func.lower(GearListing.name))))
    items = await _with_scores(listings, db)
    # Sorts are stable, so ties stay in name order.
    if sort == "top-rated":
        items.sort(key=lambda x: (x.average_rating or 0, x.review_count), reverse=True)
    elif sort == "most-reviewed":
        items.sort(key=lambda x: x.review_count, reverse=True)
    elif sort == "newest":
        items.sort(key=lambda x: x.id, reverse=True)
    return items


@router.get("/listings/{listing_id}", response_model=GearListingResponse)
async def get_listing(
    listing_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    listing = await _get_listing(listing_id, db)
    if not listing.approved and not _is_admin(current_user):
        raise HTTPException(status_code=404, detail="Listing not found")
    return (await _with_scores([listing], db))[0]


@router.post("/listings", response_model=GearListingResponse, status_code=201)
async def create_listing(
    data: GearListingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Patients send in something that isn't listed yet; an admin's own
    additions go live at once. If it is already listed (or waiting), that
    listing comes back instead of a second copy."""
    admin = _is_admin(current_user)
    listing = await _find_same(data, db)
    if listing is None:
        listing = GearListing(
            **data.model_dump(), approved=admin, submitted_by_id=current_user.id
        )
        db.add(listing)
        await db.flush()
        await db.refresh(listing)
    elif admin:
        raise HTTPException(
            status_code=409,
            detail=f"{listing.name} is already listed"
            + ("." if listing.approved else " and waiting for approval."),
        )
    return (await _with_scores([listing], db))[0]


# ── Reviews ──────────────────────────────────────────────────────────────────


@router.get("/listings/{listing_id}/reviews", response_model=list[GearReviewResponse])
async def list_reviews(
    listing_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    listing = await _get_listing(listing_id, db)
    if not listing.approved:
        raise HTTPException(status_code=404, detail="Listing not found")
    rows = await db.scalars(
        _review_query()
        .where(
            GearReview.listing_id == listing_id,
            GearReview.status != ReviewStatus.REJECTED.value,
        )
        .order_by(GearReview.created_at.desc(), GearReview.id.desc())
        .offset(skip)
        .limit(limit)
    )
    return [_review_response(r) for r in rows]


@router.post("/listings/{listing_id}/reviews", response_model=GearReviewResponse, status_code=201)
async def submit_review(
    listing_id: int,
    overall_rating: int = Form(..., ge=1, le=5),
    ratings: str = Form(..., max_length=500),
    written_narrative: str = Form(..., max_length=3000),
    confirmed_genuine: bool = Form(False),
    photo: UploadFile | None = File(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = await _get_listing(listing_id, db)

    if not confirmed_genuine:
        raise HTTPException(
            status_code=400,
            detail="Please confirm this is your own experience and you have no ties to the company.",
        )
    narrative = written_narrative.strip()
    if len(narrative) < 20:
        raise HTTPException(status_code=400, detail="Please write at least 20 characters.")

    keys = RATING_KEYS[listing.kind]
    try:
        given = json.loads(ratings)
        scores = {k: given[k] for k in keys}
    except (ValueError, KeyError, TypeError):
        scores = {}
    if not scores or any(type(v) is not int or not 1 <= v <= 5 for v in scores.values()):
        raise HTTPException(status_code=400, detail="Please give every category 1 to 5 stars.")

    prior = await db.scalar(
        select(GearReview).where(
            GearReview.user_id == current_user.id, GearReview.listing_id == listing_id
        )
    )
    if prior:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Your earlier review of {listing.name} was removed. Delete it from your "
                "dashboard before sending a new one."
                if prior.status == ReviewStatus.REJECTED.value
                else f"You have already reviewed {listing.name}. You can see it on your dashboard."
            ),
        )

    photo_url = None
    if photo is not None and photo.filename:
        extension = os.path.splitext(photo.filename)[1].lower()
        if extension not in _PHOTO_EXTENSIONS or not (photo.content_type or "").startswith("image/"):
            raise HTTPException(status_code=400, detail="The photo must be a JPG, PNG, WebP or HEIC.")
        photo_url = await save_upload(photo)

    review = GearReview(
        user_id=current_user.id,
        listing_id=listing_id,
        overall_rating=overall_rating,
        ratings=json.dumps(scores),
        written_narrative=narrative,
        photo_url=photo_url,
    )
    db.add(review)
    await db.flush()
    review = await db.scalar(_review_query().where(GearReview.id == review.id))
    return _review_response(review, private=True)


@router.get("/reviews/mine", response_model=list[GearReviewResponse])
async def list_my_reviews(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Every equipment and supplier review the current user wrote, whatever
    its status, including ones on listings still waiting for approval."""
    rows = await db.scalars(
        _review_query()
        .where(GearReview.user_id == current_user.id)
        .order_by(GearReview.created_at.desc(), GearReview.id.desc())
    )
    return [_review_response(r, private=True) for r in rows]


@router.delete("/reviews/{review_id}")
async def delete_review(
    review_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Authors can take back a review until it is approved, as with strain
    reviews."""
    review = await db.get(GearReview, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    if review.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your review")
    if review.status == ReviewStatus.APPROVED.value:
        raise HTTPException(
            status_code=400,
            detail="Approved reviews can't be deleted. Contact us if you need it removed.",
        )
    await db.delete(review)
    return {"detail": "Review deleted"}


# ── Admin ────────────────────────────────────────────────────────────────────


@router.get("/admin/listings", response_model=list[GearListingResponse])
async def admin_listings(
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Every listing, waiting ones first."""
    listings = list(
        await db.scalars(
            select(GearListing).order_by(GearListing.approved, func.lower(GearListing.name))
        )
    )
    return await _with_scores(listings, db)


@router.put("/admin/listings/{listing_id}", response_model=GearListingResponse)
async def admin_save_listing(
    listing_id: int,
    data: GearListingCreate,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Save a listing's details and show it to patients."""
    listing = await _get_listing(listing_id, db)
    if data.kind != listing.kind:
        # Its reviews are scored on that kind's categories.
        raise HTTPException(status_code=400, detail="A listing can't switch between equipment and supplier.")
    for field, value in data.model_dump(exclude={"kind"}).items():
        setattr(listing, field, value)
    listing.approved = True
    await db.flush()
    return (await _with_scores([listing], db))[0]


@router.delete("/admin/listings/{listing_id}")
async def admin_remove_listing(
    listing_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Remove a listing and its unapproved reviews. Refused while it has an
    approved review, so public reviews can't disappear by accident."""
    listing = await _get_listing(listing_id, db)
    approved = await db.scalar(
        select(func.count(GearReview.id)).where(
            GearReview.listing_id == listing_id,
            GearReview.status == ReviewStatus.APPROVED.value,
        )
    )
    if approved:
        raise HTTPException(
            status_code=409,
            detail=f"{listing.name} has approved reviews, so it can't be removed.",
        )
    await db.execute(delete(GearReview).where(GearReview.listing_id == listing_id))
    await db.execute(delete(GearListing).where(GearListing.id == listing_id))
    return {"detail": "Listing removed"}


@router.get("/admin/reviews", response_model=list[GearReviewResponse])
async def admin_pending_reviews(
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    rows = await db.scalars(
        _review_query()
        .where(GearReview.status == ReviewStatus.PENDING.value)
        .order_by(GearReview.created_at, GearReview.id)
    )
    return [_review_response(r, private=True) for r in rows]


@router.patch("/admin/reviews/{review_id}", response_model=GearReviewResponse)
async def admin_moderate_review(
    review_id: int,
    data: ReviewModerateRequest,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    review = await db.scalar(_review_query().where(GearReview.id == review_id))
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    if data.action == "reject":
        review.status = ReviewStatus.REJECTED.value
        review.rejection_reason = data.rejection_reason
    else:
        if not review.listing.approved:
            raise HTTPException(
                status_code=409,
                detail=f"Approve the listing for {review.listing.name} first.",
            )
        review.status = ReviewStatus.APPROVED.value
        review.rejection_reason = None
        # Kudos come with approval, once per review, so sending and deleting
        # reviews over and over earns nothing.
        rewarded = await db.scalar(
            select(KudosEvent.id).where(
                KudosEvent.reference_type == _KUDOS_REFERENCE,
                KudosEvent.reference_id == review.id,
            )
        )
        if rewarded is None:
            await award_kudos(
                review.user_id,
                KudosEventType.REVIEW_SUBMITTED,
                db,
                reference_id=review.id,
                reference_type=_KUDOS_REFERENCE,
            )
    await db.flush()
    return _review_response(review, private=True)
