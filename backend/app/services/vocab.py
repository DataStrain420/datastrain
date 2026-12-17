"""One list of words for effects and conditions, shared by the review form,
the strain filters and the stored reviews.

Filters match reviews by these exact words, so a review saved as "Chill" was
never found by the "Relaxed" filter. Everything written to a review goes
through canonical_effect / canonical_condition, and normalize_review_words
rewrites older rows once at startup.
"""

import json
import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger("datastrain.vocab")

EFFECTS = [
    "Relaxed", "Euphoric", "Happy", "Energetic", "Creative", "Focused",
    "Sleepy", "Hungry", "Couch-Locked", "Numb", "Optimistic", "Sedated",
    "Amused", "Aroused", "Chatty", "Floaty", "Giggly", "Heavy", "Motivated",
    "Tingly", "Trippy",
]

CONDITIONS = [
    "Chronic Pain", "Anxiety", "Insomnia", "Depression", "Nausea", "PTSD",
    "Muscle Spasms", "Appetite Loss", "Inflammation", "Migraines", "ADHD",
    "Epilepsy", "Arthritis", "Fibromyalgia",
]

# Older words (from earlier versions of the form and the demo data) and the
# word each now becomes. Keys are lower case.
_EFFECT_ALIASES = {
    "chill": "Relaxed",
    "calm": "Relaxed",
    "euphoria": "Euphoric",
    "joyful": "Happy",
    "uplifted": "Happy",
    "energised": "Energetic",
    "energized": "Energetic",
    "talkative": "Chatty",
    "couch locked": "Couch-Locked",
}
_CONDITION_ALIASES = {
    "pain": "Chronic Pain",
}

_EFFECT_BY_LOWER = {e.lower(): e for e in EFFECTS}
_CONDITION_BY_LOWER = {c.lower(): c for c in CONDITIONS}


def canonical_effect(word: str) -> str:
    w = word.strip()
    key = w.lower()
    return _EFFECT_ALIASES.get(key) or _EFFECT_BY_LOWER.get(key) or w


def canonical_condition(word: str) -> str:
    w = word.strip()
    key = w.lower()
    return _CONDITION_ALIASES.get(key) or _CONDITION_BY_LOWER.get(key) or w


def canonical_effects(words: list[str]) -> list[str]:
    out: list[str] = []
    for w in words:
        c = canonical_effect(w)
        if c not in out:
            out.append(c)
    return out


async def normalize_review_words(db: AsyncSession) -> int:
    """Rewrite stored review effects and condition names to the current
    words. Safe to run repeatedly: rows already correct are left alone.
    Returns how many rows changed."""
    from app.models import ConditionRating, Review

    changed = 0
    for rev in await db.scalars(select(Review).where(Review.effects.is_not(None))):
        try:
            words = json.loads(rev.effects)
        except (TypeError, ValueError):
            continue
        if not isinstance(words, list):
            continue
        fixed = canonical_effects([str(w) for w in words])
        if fixed != words:
            rev.effects = json.dumps(fixed)
            changed += 1
    for cr in await db.scalars(select(ConditionRating)):
        fixed = canonical_condition(cr.condition_name)
        if fixed != cr.condition_name:
            cr.condition_name = fixed
            changed += 1
    if changed:
        await db.commit()
        logger.info("Normalized effect/condition words on %d rows", changed)
    return changed
