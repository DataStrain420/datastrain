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


async def _send(
    to: str, subject: str, text: str, html_body: str, what: str, reply_to: str | None = None
) -> bool:
    """Send one email through Resend. False if it couldn't be sent."""
    if not settings.RESEND_API_KEY:
        if settings.is_sqlite:
            # Local dev without email: log it so the flow can be tested.
            logger.warning("RESEND_API_KEY not set; %s for %s:\n%s", what, to, text)
        else:
            logger.error("RESEND_API_KEY not set; could not send %s", what)
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                json={
                    "from": settings.EMAIL_FROM or settings.SIGNUP_NOTIFY_FROM,
                    "to": [to],
                    "subject": subject,
                    "text": text,
                    "html": html_body,
                    **({"reply_to": reply_to} if reply_to else {}),
                },
            )
            r.raise_for_status()
        return True
    except Exception:
        logger.exception("Sending %s failed", what)
        return False


async def send_password_reset_email(to: str, username: str, reset_url: str, minutes: int) -> None:
    text = (
        f"Hi {username},\n\n"
        "Someone asked to reset the password for your DataStrain account.\n"
        f"Choose a new password here (the link works once, for {minutes} minutes):\n\n"
        f"{reset_url}\n\n"
        "If this wasn't you, ignore this email: your password stays the same.\n\n"
        "DataStrain"
    )
    await _send(
        to,
        "Reset your DataStrain password",
        text,
        render_password_reset_html(username, reset_url, minutes),
        "password reset email",
    )


async def send_invite_email(to: str, url: str) -> None:
    """Early access approved, no account yet: the create-account link."""
    text = (
        "Good news: you've been given early access to DataStrain.\n\n"
        "Create your account here:\n\n"
        f"{url}\n\n"
        "The link is just for you, so please don't share it.\n\n"
        "DataStrain"
    )
    await _send(
        to,
        "You're in: create your DataStrain account",
        text,
        _render_email(
            title="Create your DataStrain account",
            preheader="You've been given early access to DataStrain.",
            heading="You're in",
            paragraphs=[
                "Good news: you've been given early access to DataStrain.",
                "Tap the button below to create your account.",
            ],
            button="Create your account",
            url=url,
            footnote="This link is just for you, so please don't share it.",
        ),
        "invite email",
    )


async def send_access_on_email(to: str) -> None:
    """Early access approved for someone who already has an account."""
    url = settings.SITE_URL.rstrip("/") + "/login"
    text = (
        "Good news: your DataStrain account now has early access.\n\n"
        f"Sign in here: {url}\n\n"
        "DataStrain"
    )
    await _send(
        to,
        "Your DataStrain account is ready",
        text,
        _render_email(
            title="Your DataStrain account is ready",
            preheader="Your account now has early access.",
            heading="You're in",
            paragraphs=["Good news: your DataStrain account now has early access."],
            button="Sign in",
            url=url,
            footnote=None,
        ),
        "access email",
    )


async def send_contact_message(name: str, email: str, topic: str, message: str) -> bool:
    """A contact-form message, emailed to the owner. Replying to it writes to
    the person who sent it. Goes to SIGNUP_NOTIFY_EMAIL, or the first
    ADMIN_EMAILS address. False if it wasn't sent, so the form can say so."""
    to = settings.SIGNUP_NOTIFY_EMAIL or next(iter(settings.admin_email_list), "")
    if not to:
        logger.error("No SIGNUP_NOTIFY_EMAIL or ADMIN_EMAILS; could not send contact message")
        return False
    text = f"From: {name} <{email}>\nTopic: {topic}\n\n{message}"
    return await _send(
        to,
        f"DataStrain contact form: {topic}",
        text,
        f'<pre style="font-family:{_FONT};font-size:15px;white-space:pre-wrap;">{html.escape(text)}</pre>',
        "contact message",
        reply_to=email,
    )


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
    return _render_email(
        title="Reset your DataStrain password",
        preheader=f"Choose a new password for your DataStrain account. The link works for {minutes} minutes.",
        heading="Reset your password",
        paragraphs=[
            f"Hi {username},",
            "Someone asked to reset the password for your DataStrain account. Tap the button below to choose a new one.",
        ],
        button="Choose a new password",
        url=reset_url,
        footnote=f"This link works once and expires in {minutes} minutes. If you didn't ask for this, you can ignore this email: your password stays the same.",
    )


def _render_email(
    *,
    title: str,
    preheader: str,
    heading: str,
    paragraphs: list[str],
    button: str,
    url: str,
    footnote: str | None,
) -> str:
    """The branded card layout every patient email uses. Plain-text
    arguments; they are escaped here."""
    site = settings.SITE_URL.rstrip("/")
    url = html.escape(url, quote=True)
    logo = html.escape(site + "/brand/email-logo.png", quote=True)
    paras = "".join(
        f'<p style="margin:0 0 {"28px" if i == len(paragraphs) - 1 else "16px"} 0;font-size:16px;line-height:24px;color:#d5dbe0;">{html.escape(t)}</p>'
        for i, t in enumerate(paragraphs)
    )
    foot = (
        f'<p style="margin:24px 0 0 0;font-size:14px;line-height:21px;color:{_MUTED};">{html.escape(footnote)}</p>'
        if footnote
        else ""
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>{html.escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:{_BG_DEEP};">
<div style="display:none;max-height:0;overflow:hidden;">{html.escape(preheader)}</div>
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
            <h1 style="margin:28px 0 12px 0;font-size:24px;line-height:32px;font-weight:700;color:#ffffff;">{html.escape(heading)}</h1>
            {paras}
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td align="center" bgcolor="{_PRIMARY}" style="border-radius:10px;background-color:{_PRIMARY};">
                  <a href="{url}" style="display:block;padding:14px 24px;font-family:{_FONT};font-size:16px;font-weight:700;color:{_BG_DEEP};text-decoration:none;border-radius:10px;">{html.escape(button)}</a>
                </td>
              </tr>
            </table>
            {foot}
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
