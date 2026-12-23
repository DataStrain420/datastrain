from datetime import datetime

from pydantic import BaseModel, Field


class PharmacyCreate(BaseModel):
    name: str = Field(max_length=200)
    location: str = Field(max_length=300)
    website: str | None = None
    logo_url: str | None = None
    description: str | None = None
    verified: bool = False
    api_endpoint: str | None = None
    is_active: bool = True


class PharmacyResponse(BaseModel):
    id: int
    name: str
    location: str | None  # blank until the company confirms it
    website: str | None
    logo_url: str | None
    description: str | None
    verified: bool
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
