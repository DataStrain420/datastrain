from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin
from app.database import get_db
from app.models import Clinic, CompanyConfirmation, Grower, Pharmacy

router = APIRouter(prefix="/admin/companies", tags=["admin"])

Kind = Literal["grower", "pharmacy", "clinic"]
_MODELS = {"grower": Grower, "pharmacy": Pharmacy, "clinic": Clinic}
_FIELDS = {
    "grower": (
        "website",
        "phone_number",
        "address_street",
        "address_city",
        "address_postcode",
        "address_country",
    ),
    "pharmacy": ("website", "location"),
    "clinic": (
        "website",
        "location",
        "consultation_style",
        "consultation_fee_gbp",
        "cqc_report_url",
    ),
}


class CompanyDetails(BaseModel):
    website: str | None = Field(default=None, max_length=500)
    phone_number: str | None = Field(default=None, max_length=40)
    address_street: str | None = Field(default=None, max_length=200)
    address_city: str | None = Field(default=None, max_length=100)
    address_postcode: str | None = Field(default=None, max_length=20)
    address_country: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=300)
    consultation_style: str | None = Field(default=None, max_length=200)
    consultation_fee_gbp: int | None = Field(default=None, ge=0, le=10000)
    cqc_report_url: str | None = Field(default=None, max_length=500, pattern=r"^\s*(https?://.*)?$")

    @field_validator("consultation_fee_gbp", mode="before")
    @classmethod
    def _blank_fee(cls, value):
        # The admin form sends text, and an empty box means "no fee".
        return None if value == "" else value


class CompanyResponse(BaseModel):
    kind: Kind
    id: int
    name: str
    confirmed: bool
    details: dict[str, str | int | None]


def _to_response(kind: Kind, company, confirmed: bool) -> CompanyResponse:
    return CompanyResponse(
        kind=kind,
        id=company.id,
        name=company.name,
        confirmed=confirmed,
        details={f: getattr(company, f) for f in _FIELDS[kind]},
    )


async def _get(kind: Kind, company_id: int, db: AsyncSession):
    company = await db.get(_MODELS[kind], company_id)
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    record = await db.scalar(
        select(CompanyConfirmation).where(
            CompanyConfirmation.kind == kind, CompanyConfirmation.company_id == company_id
        )
    )
    return company, record


@router.get("", response_model=list[CompanyResponse])
async def list_companies(
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Every company with its stored details, including ones patients can't see yet."""
    return [
        _to_response(kind, c, bool(c.confirmed))
        for kind, model in _MODELS.items()
        for c in await db.scalars(select(model).order_by(model.name))
    ]


@router.post("/{kind}/{company_id}/confirm", response_model=CompanyResponse)
async def confirm_company(
    kind: Kind,
    company_id: int,
    data: CompanyDetails,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(get_current_admin),
):
    """Save the details a company has confirmed and show them to patients."""
    company, record = await _get(kind, company_id, db)
    for field, value in data.model_dump(exclude_unset=True).items():
        if field not in _FIELDS[kind]:
            continue
        if isinstance(value, str):
            value = value.strip() or None
        if field == "location" and value is None:
            raise HTTPException(status_code=422, detail="Location is needed")
        setattr(company, field, value)
    if not record:
        db.add(CompanyConfirmation(kind=kind, company_id=company_id, confirmed_by=admin["email"]))
    await db.flush()
    return _to_response(kind, company, True)


@router.delete("/{kind}/{company_id}/confirm", response_model=CompanyResponse)
async def unconfirm_company(
    kind: Kind,
    company_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    """Hide a company's details and badge again. The details stay stored."""
    company, record = await _get(kind, company_id, db)
    if record:
        await db.delete(record)
        await db.flush()
    return _to_response(kind, company, False)
