"""Keeps combined condition figures from giving away one patient's answer.

Condition totals include answers patients chose to keep private. On a batch
or strain with only one or two reviews, "Best for PTSD" would point straight
at the reviewer, so nothing about conditions is shown until there are enough
approved reviews to hide in.
"""

from sqlalchemy import func, or_, select

from app.models import Batch, ConditionRating, Review, ReviewStatus

MIN_REVIEWS_FOR_CONDITIONS = 5


def batches_showing_conditions():
    """Ids of batches with enough approved reviews."""
    return (
        select(Review.batch_id)
        .where(Review.status == ReviewStatus.APPROVED.value)
        .group_by(Review.batch_id)
        .having(func.count(Review.id) >= MIN_REVIEWS_FOR_CONDITIONS)
    )


def strains_showing_conditions():
    """Ids of strains with enough approved reviews across all batches."""
    return (
        select(Batch.strain_id)
        .join(Review, Review.batch_id == Batch.id)
        .where(Review.status == ReviewStatus.APPROVED.value)
        .group_by(Batch.strain_id)
        .having(func.count(Review.id) >= MIN_REVIEWS_FOR_CONDITIONS)
    )


def batches_matching_condition(condition: str):
    """Ids of batches a condition filter may return: a reviewer made this
    condition public, or there are enough reviews to hide in."""
    return (
        select(Review.batch_id)
        .join(ConditionRating, ConditionRating.review_id == Review.id)
        .where(
            Review.status == ReviewStatus.APPROVED.value,
            func.lower(ConditionRating.condition_name) == condition.lower(),
            or_(
                Review.conditions_public.is_(True),
                Review.batch_id.in_(batches_showing_conditions()),
            ),
        )
    )


def strains_matching_condition(condition: str):
    """The same rule for strains, counting reviews across all batches."""
    return (
        select(Batch.strain_id)
        .join(Review, Review.batch_id == Batch.id)
        .join(ConditionRating, ConditionRating.review_id == Review.id)
        .where(
            Review.status == ReviewStatus.APPROVED.value,
            func.lower(ConditionRating.condition_name) == condition.lower(),
            or_(
                Review.conditions_public.is_(True),
                Batch.strain_id.in_(strains_showing_conditions()),
            ),
        )
    )
