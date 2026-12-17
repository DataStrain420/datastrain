"""Emails to patients, sent through Resend (https://resend.com).

Needs RESEND_API_KEY. The sender is EMAIL_FROM (falls back to
SIGNUP_NOTIFY_FROM); Resend only delivers to addresses other than the
account owner's once that sender's domain is verified in Resend.
Failures are logged and never surface to the person asking.
"""

import html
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
    html_body = render_password_reset_html(username, reset_url, minutes)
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
                    "html": html_body,
                },
            )
            r.raise_for_status()
    except Exception:
        logger.exception("Password reset email failed")


# ─── Branded HTML ────────────────────────────────────────────────────────────
# Email clients ignore <style> blocks and SVG unevenly, so everything is
# inline and table-based, and the logo is a PNG served from the site
# (/brand/email-logo.png, which the preview gate lets through).
# Colours match frontend/src/lib/brand.ts.

_BG_DEEP = "#14181b"
_BG_CARD = "#1d2428"
_PRIMARY = "#51ed92"
_SECONDARY = "#0ad6da"
_MUTED = "#95a1ac"
_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"


def render_password_reset_html(username: str, reset_url: str, minutes: int) -> str:
    site = settings.SITE_URL.rstrip("/")
    name = html.escape(username)
    url = html.escape(reset_url, quote=True)
    logo = html.escape(site + "/brand/email-logo.png", quote=True)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>Reset your DataStrain password</title>
</head>
<body style="margin:0;padding:0;background-color:{_BG_DEEP};">
<div style="display:none;max-height:0;overflow:hidden;">Choose a new password for your DataStrain account. The link works for {minutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:{_BG_DEEP};">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
        <tr>
          <td align="center" style="padding:0 0 28px 0;">
            <a href="{html.escape(site, quote=True)}" style="text-decoration:none;">
              <img src="{logo}" width="228" height="50" alt="DataStrain" style="display:block;border:0;width:228px;height:auto;color:#ffffff;font-family:{_FONT};font-size:24px;font-weight:bold;">
            </a>
          </td>
        </tr>
        <tr>
          <td style="background-color:{_BG_CARD};border:1px solid #1f3a3c;border-radius:16px;padding:36px 32px;font-family:{_FONT};">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="height:3px;line-height:3px;font-size:0;background-color:{_PRIMARY};background-image:linear-gradient(90deg,{_PRIMARY},{_SECONDARY});border-radius:3px;">&nbsp;</td>
              </tr>
            </table>
            <h1 style="margin:28px 0 12px 0;font-size:24px;line-height:32px;font-weight:700;color:#ffffff;">Reset your password</h1>
            <p style="margin:0 0 16px 0;font-size:16px;line-height:24px;color:#d5dbe0;">Hi {name},</p>
            <p style="margin:0 0 28px 0;font-size:16px;line-height:24px;color:#d5dbe0;">Someone asked to reset the password for your DataStrain account. Tap the button below to choose a new one.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td align="center" bgcolor="{_PRIMARY}" style="border-radius:10px;background-color:{_PRIMARY};">
                  <a href="{url}" style="display:block;padding:14px 24px;font-family:{_FONT};font-size:16px;font-weight:700;color:{_BG_DEEP};text-decoration:none;border-radius:10px;">Choose a new password</a>
                </td>
              </tr>
            </table>
            <p style="margin:24px 0 0 0;font-size:14px;line-height:21px;color:{_MUTED};">This link works once and expires in {minutes} minutes. If you didn't ask for this, you can ignore this email: your password stays the same.</p>
            <p style="margin:24px 0 0 0;padding-top:20px;border-top:1px solid #2a3338;font-size:12px;line-height:18px;color:{_MUTED};">Button not working? Copy this link into your browser:<br><a href="{url}" style="color:{_PRIMARY};word-break:break-all;">{url}</a></p>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 16px 0 16px;font-family:{_FONT};font-size:12px;line-height:18px;color:{_MUTED};">
            DataStrain &middot; Reviews by UK medical cannabis patients<br>
            <a href="{html.escape(site, quote=True)}" style="color:{_MUTED};text-decoration:underline;">{html.escape(site.split("//")[-1])}</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>"""
