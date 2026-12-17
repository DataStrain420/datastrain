"""Emails to patients, sent through Resend (https://resend.com).

Needs RESEND_API_KEY. The sender is EMAIL_FROM (falls back to
SIGNUP_NOTIFY_FROM); Resend only delivers to addresses other than the
account owner's once that sender's domain is verified in Resend.
Failures are logged and never surface to the person asking.
"""

import logging

import httpx

from app.config import settings

logger = logging.getLogger("datastrain.email")


async def send_password_reset_email(to: str, username: str, reset_url: str, minutes: int) -> None:
    if not settings.RESEND_API_KEY:
        if settings.is_sqlite:
            # Local dev without email: print the link so the flow can be tested.
            logger.warning("RESEND_API_KEY not set; password reset link for %s: %s", to, reset_url)
        else:
            logger.error("RESEND_API_KEY not set; could not send password reset email")
        return

    text = (
        f"Hi {username},\n\n"
        "Someone asked to reset the password for your DataStrain account.\n"
        f"Choose a new password here (the link works once, for {minutes} minutes):\n\n"
        f"{reset_url}\n\n"
        "If this wasn't you, ignore this email: your password stays the same.\n\n"
        "DataStrain"
    )
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                json={
                    "from": settings.EMAIL_FROM or settings.SIGNUP_NOTIFY_FROM,
                    "to": [to],
                    "subject": "Reset your DataStrain password",
                    "text": text,
                },
            )
            r.raise_for_status()
    except Exception:
        logger.exception("Password reset email failed")
