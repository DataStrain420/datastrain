"""Readable URL slugs for strain pages, e.g. /strain/amnesia-haze.

Slugs are worked out from the strain's name rather than stored, so no schema
change is needed. When two strains share a name, each gets its grower's name
appended (amnesia-haze-noidecs), and if that still clashes, its id.
"""

import re
import unicodedata

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Grower, Strain


def slugify(text: str | None) -> str:
    if not text:
        return ""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    text = text.lower().replace("&", " and ").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


async def _strain_rows(db: AsyncSession):
    return (
        await db.execute(
            select(Strain.id, Strain.name, Grower.name)
            .outerjoin(Grower, Strain.grower_id == Grower.id)
            .order_by(Strain.id)
        )
    ).all()


def _canonical(rows) -> tuple[dict[int, str], dict[int, str]]:
    """(canonical slug, name-only slug) for every strain id."""
    base = {sid: slugify(name) or "strain" for sid, name, _ in rows}
    counts: dict[str, int] = {}
    for s in base.values():
        counts[s] = counts.get(s, 0) + 1

    slugs: dict[int, str] = {}
    for sid, _name, grower in rows:
        slug = base[sid]
        if counts[slug] > 1:
            grower_slug = slugify(grower)
            slug = f"{slug}-{grower_slug}" if grower_slug else f"{slug}-{sid}"
        slugs[sid] = slug

    # Same name AND same grower, or a name that is only digits (it would
    # read as an id), falls back to an id suffix.
    seen: dict[str, int] = {}
    for s in slugs.values():
        seen[s] = seen.get(s, 0) + 1
    for sid, s in slugs.items():
        if seen[s] > 1 or s.isdigit():
            slugs[sid] = f"{s}-{sid}"
    return slugs, base


async def strain_slug_map(db: AsyncSession) -> dict[int, str]:
    """Canonical slug for every strain, keyed by strain id."""
    slugs, _ = _canonical(await _strain_rows(db))
    return slugs


async def resolve_strain_ref(db: AsyncSession, ref: str) -> int | None:
    """Turn a URL segment (an id or a slug) into a strain id."""
    if ref.isdigit():
        return int(ref)
    ref = ref.lower()
    slugs, base = _canonical(await _strain_rows(db))
    for sid, slug in slugs.items():
        if slug == ref:
            return sid
    # A bare name slug that several strains share: take the oldest, so a
    # hand-typed link still lands on that strain.
    for sid, slug in base.items():
        if slug == ref:
            return sid
    return None
