from fastapi import HTTPException


def parse_approved_filter(value: str | None) -> bool | None:
    """Turn an ``?approved=`` query value into a filter.

    ``true``/``false`` (and 1/0, yes/no) filter by approval; an empty value or
    ``all`` means no filter. The admin catalogue pages send ``?approved=`` to
    list everything, which a plain ``bool`` parameter rejected with a 422 and
    left those pages empty.
    """
    if value is None:
        return None
    v = value.strip().lower()
    if v in ("", "all", "any"):
        return None
    if v in ("true", "1", "yes"):
        return True
    if v in ("false", "0", "no"):
        return False
    raise HTTPException(status_code=422, detail="approved must be true, false or all")
