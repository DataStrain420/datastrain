"""Removing patient-submitted batches and strains that an admin rejects.

Patients can send in a batch (and a new strain) from the review form. Until
an admin approves it, it sits in the moderation queue. Rejecting it removes
it, together with anything that only exists because of it: the reviews
written against it that were never approved, their votes, comments and
condition ratings, and library entries that point at it.

Anything already approved is left alone: rejecting is refused instead, so
public reviews and scores can't disappear from the queue by accident.
"""

from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    Batch,
    BatchTerpene,
    HelpfulVote,
    PharmacyStock,
    Review,
    ReviewStatus,
    Strain,
    User,
    UserLibraryEntry,
)


async def remove_pending_batch(batch: Batch, db: AsyncSession) -> int:
    """Delete an unapproved batch and its unapproved reviews.

    Returns how many reviews were removed. Raises 409 if the batch, or any
    review on it, is already approved.
    """
    if batch.approved:
        raise HTTPException(
            status_code=409,
            detail="This batch is already approved, so it can't be rejected here.",
        )

    reviews = (
        await db.execute(
            select(Review)
            .options(selectinload(Review.condition_ratings), selectinload(Review.comments))
            .where(Review.batch_id == batch.id)
        )
    ).scalars().all()
    if any(r.status == ReviewStatus.APPROVED.value for r in reviews):
        raise HTTPException(
            status_code=409,
            detail="An approved review is attached to this batch. Reject that review first.",
        )

    review_ids = [r.id for r in reviews]
    if review_ids:
        await db.execute(delete(HelpfulVote).where(HelpfulVote.review_id.in_(review_ids)))
    for review in reviews:
        author = await db.get(User, review.user_id)
        if author and author.review_count > 0:
            author.review_count -= 1
        await db.delete(review)

    await db.execute(delete(UserLibraryEntry).where(UserLibraryEntry.batch_id == batch.id))
    await db.execute(delete(PharmacyStock).where(PharmacyStock.batch_id == batch.id))
    await db.flush()
    # Core deletes, so no relationship has to be lazy-loaded (async session).
    await db.execute(delete(BatchTerpene).where(BatchTerpene.batch_id == batch.id))
    await db.execute(delete(Batch).where(Batch.id == batch.id))
    await db.flush()
    return len(review_ids)


async def remove_pending_strain(strain: Strain, db: AsyncSession) -> int:
    """Delete an unapproved strain and its unapproved batches.

    Returns how many batches were removed. Raises 409 if the strain or any
    of its batches is already approved.
    """
    if strain.approved:
        raise HTTPException(
            status_code=409,
            detail="This strain is already approved, so it can't be rejected here.",
        )

    batches = (
        await db.execute(select(Batch).where(Batch.strain_id == strain.id))
    ).scalars().all()
    if any(b.approved for b in batches):
        raise HTTPException(
            status_code=409,
            detail="An approved batch belongs to this strain, so it can't be rejected.",
        )

    for batch in batches:
        await remove_pending_batch(batch, db)

    await db.execute(delete(UserLibraryEntry).where(UserLibraryEntry.strain_id == strain.id))
    await db.execute(
        update(User).where(User.pinned_strain_id == strain.id).values(pinned_strain_id=None)
    )
    await db.execute(delete(Strain).where(Strain.id == strain.id))
    await db.flush()
    return len(batches)
