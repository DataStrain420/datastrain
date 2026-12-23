"""Hides the made-up demo batches that seed.py creates, and their reviews.

seed.py puts random THC and terpene figures under real companies' names. The
live database was once filled with it, so unless SHOW_DEMO_DATA is on, every
ORM query leaves those batches and any review of them out. Nothing is deleted:
switch the setting on and they come back.
"""

from sqlalchemy import event, select
from sqlalchemy.orm import Session, with_loader_criteria

from app.config import settings
from app.models import Batch, ConditionRating, Review

# Exactly the batch numbers seed.py writes: one per demo strain (001-027),
# plus a second "B" batch for six of them.
DEMO_BATCH_NUMBERS = tuple(
    [f"BN-2026-{n:03d}" for n in range(1, 28)]
    + [f"BN-2026-{n:03d}B" for n in (1, 6, 11, 16, 21, 26)]
)

# These subqueries use the plain tables, so the filters below don't get
# applied to them as well.
_batches = Batch.__table__
_reviews = Review.__table__
_demo_batch_ids = select(_batches.c.id).where(_batches.c.batch_number.in_(DEMO_BATCH_NUMBERS))
_demo_review_ids = select(_reviews.c.id).where(_reviews.c.batch_id.in_(_demo_batch_ids))

_HIDE_DEMO = (
    with_loader_criteria(Batch, Batch.batch_number.not_in(DEMO_BATCH_NUMBERS), include_aliases=True),
    with_loader_criteria(Review, Review.batch_id.not_in(_demo_batch_ids), include_aliases=True),
    with_loader_criteria(
        ConditionRating, ConditionRating.review_id.not_in(_demo_review_ids), include_aliases=True
    ),
)


@event.listens_for(Session, "do_orm_execute")
def _hide_demo_data(state):
    if (
        state.is_select
        and not settings.show_demo_data
        and not state.execution_options.get("include_demo_data", False)
    ):
        state.statement = state.statement.options(*_HIDE_DEMO)
