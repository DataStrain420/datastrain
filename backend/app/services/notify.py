"""Owner notifications for new early-access sign-ups.

Configured by environment variables; each channel is skipped when unset:
  SIGNUP_WEBHOOK_URL   Google Chat, Discord or Slack incoming-webhook URL
  RESEND_API_KEY       Resend API key, for email
  SIGNUP_NOTIFY_EMAIL  address to email (needs RESEND_API_KEY)
  SIGNUP_NOTIFY_FROM   sender, e.g. "DataStrain <hello@datastrain.co.uk>"
Failures are logged and never affect the sign-up itself.
"""

import logging

import httpx

from app.config import settings

logger = logging.getLogger("datastrain.notify")


async def notify_new_signup(email: str, source: str | None) -> None:
    text = f"New DataStrain early-access sign-up: {email}" + (f" (from {source})" if source else "")
    approve_url = settings.SITE_URL.rstrip("/") + "/admin/early-access"
    text += f"\nApprove and give them a password: {approve_url}"
    async with httpx.AsyncClient(timeout=10) as client:
        if settings.SIGNUP_WEBHOOK_URL:
            url = settings.SIGNUP_WEBHOOK_URL
            # Discord wants "content"; Google Chat and Slack both take "text".
            body = {"content": text} if "discord" in url else {"text": text}
            try:
                r = await client.post(url, json=body)
                r.raise_for_status()
            except Exception:
                logger.exception("Sign-up webhook failed")

        if settings.RESEND_API_KEY and settings.SIGNUP_NOTIFY_EMAIL:
            try:
                r = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                    json={
                        "from": settings.SIGNUP_NOTIFY_FROM,
                        "to": [settings.SIGNUP_NOTIFY_EMAIL],
                        "subject": f"New early-access sign-up: {email}",
                        "text": text,
                    },
                )
                r.raise_for_status()
            except Exception:
                logger.exception("Sign-up email failed")
