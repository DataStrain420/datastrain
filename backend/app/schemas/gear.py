from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.services.gear import CATEGORIES

Kind = Literal["equipment", "supplier"]


class GearListingCreate(BaseModel):
    kind: Kind
    name: str = Field(min_length=2, max_length=120)
    category: str
    maker: str | None = Field(default=None, max_length=120)
    website: str | None = Field(default=None, max_length=500)

    @field_validator("name", "maker", "website", mode="before")
    @classmethod
    def _tidy(cls, value):
        # Collapse spaces, and treat an empty box as "not given".
        return (" ".join(value.split()) or None) if isinstance(value, str) else value

    @field_validator("website")
    @classmethod
    def _web_link(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if "://" not in value:
            value = f"https://{value}"
        if not value.lower().startswith(("https://", "http://")) or " " in value:
            raise ValueError("Enter a web address, like https://example.com")
        return value

    @model_validator(mode="after")
    def _fits_kind(self):
        if self.category not in CATEGORIES[self.kind]:
            raise ValueError("Pick a category from the list")
        if self.kind == "supplier":
            self.maker = None
        return self


class GearListingResponse(BaseModel):
    id: int
    kind: Kind
    name: str
    category: str
    maker: str | None
    website: str | None
    approved: bool
    # Scores count approved reviews only; None until there is one.
    average_rating: float | None = None
    rating_averages: dict[str, float] = {}
    review_count: int = 0
    created_at: datetime


class GearReviewResponse(BaseModel):
    id: int
    listing_id: int
    listing_name: str
    listing_kind: Kind
    listing_approved: bool
    username: str
    avatar_url: str | None
    community_status: str | None
    overall_rating: int
    ratings: dict[str, int]
    written_narrative: str
    photo_url: str | None
    status: str
    is_verified: bool
    # Only filled in for the author and admins.
    rejection_reason: str | None = None
    created_at: datetime
