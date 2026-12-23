"""What the site may show about a grower, pharmacy or clinic.

Contact details were first filled in from seed.py, not by the companies, so
phone numbers, addresses, clinic fees, CQC links and the Verified badge stay
hidden until an admin records that the company has confirmed them (Admin > Companies).
"""

from pydantic import BaseModel

# Response fields left blank until the company is confirmed.
UNCONFIRMED_HIDDEN_FIELDS = (
    "phone_number",
    "address_street",
    "address_city",
    "address_postcode",
    "address_country",
    "location",
    "consultation_style",  # clinics: says where in-person appointments are held
    "consultation_fee_gbp",  # clinics: most stored fees didn't match the clinic's own site
    "cqc_report_url",
)


def public_company[T: BaseModel](schema: type[T], company) -> T:
    """A company as patients see it. `verified` means confirmed by the company;
    the old `verified` column was set by the seed script and is ignored."""
    response = schema.model_validate(company)
    update: dict = {"verified": bool(company.confirmed)}
    if not company.confirmed:
        update |= {f: None for f in UNCONFIRMED_HIDDEN_FIELDS if f in schema.model_fields}
    return response.model_copy(update=update)
