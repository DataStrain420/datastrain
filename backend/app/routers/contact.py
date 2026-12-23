"""The contact page's form: emails the message to the owner.

Messages aren't stored, as they can hold health details or deletion requests.
The form only says "sent" once the email service has accepted the message.
"""

import time
from collections import deque

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.config import settings
from app.routers.early_access import _normalize_email
from app.services.email import send_contact_message

router = APIRouter(prefix="/contact", tags=["contact"])

# The form is open to anyone, and shares its email allowance with password
# resets and invites, so cap how many it can send.
_MAX_PER_HOUR = 20
_sent_at: deque[float] = deque()


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=320)
    topic: str = Field(min_length=1, max_length=60)
    message: str = Field(min_length=1, max_length=5000)
    # Hidden on the page. Only bots fill it in.
    extra: str = Field(default="", max_length=500)

    @field_validator("email")
    @classmethod
    def _valid_email(cls, v: str) -> str:
        return _normalize_email(v)

    @field_validator("name", "topic")
    @classmethod
    def _one_line(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Please fill this in")
        return v


class ContactResponse(BaseModel):
    ok: bool


@router.post("", response_model=ContactResponse)
async def send_contact(body: ContactRequest):
    if settings.DEMO_MODE:
        raise HTTPException(status_code=400, detail="The demo doesn't send messages. Leave the demo to contact us.")
    if body.extra:
        return ContactResponse(ok=True)

    now = time.monotonic()
    while _sent_at and now - _sent_at[0] > 3600:
        _sent_at.popleft()
    if len(_sent_at) >= _MAX_PER_HOUR:
        raise HTTPException(status_code=429, detail="Too many messages right now. Please email us instead.")
    _sent_at.append(now)

    if not await send_contact_message(body.name, body.email, body.topic, body.message):
        raise HTTPException(status_code=502, detail="Your message couldn't be sent.")
    return ContactResponse(ok=True)
