"""Where uploaded images (review photos, avatars, report screenshots) live.

With SUPABASE_URL and SUPABASE_SERVICE_KEY set, files go to a public
Supabase Storage bucket (SUPABASE_STORAGE_BUCKET, default "uploads") and the
stored URL is the bucket's public https URL. That storage survives deploys,
unlike the Railway container's disk.

Without them (local dev), files are written to backend/uploads/ and served
by the /uploads StaticFiles mount in main.py, as before.
"""

import logging
import os
import uuid

import httpx
from fastapi import HTTPException, UploadFile

from app.config import settings

logger = logging.getLogger("datastrain.uploads")

UPLOADS_DIR = settings.UPLOADS_DIR or os.path.join(os.path.dirname(__file__), "..", "..", "uploads")

_CONTENT_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".heic": "image/heic",
    ".heif": "image/heif",
}

_bucket_checked = False


def _supabase_enabled() -> bool:
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_KEY)


def _headers() -> dict[str, str]:
    key = settings.SUPABASE_SERVICE_KEY
    return {"Authorization": f"Bearer {key}", "apikey": key}


async def _ensure_bucket(client: httpx.AsyncClient) -> None:
    """Create the public bucket the first time, if it isn't there yet."""
    global _bucket_checked
    if _bucket_checked:
        return
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET
    r = await client.get(f"{base}/storage/v1/bucket/{bucket}", headers=_headers())
    if r.status_code != 200:
        r = await client.post(
            f"{base}/storage/v1/bucket",
            headers=_headers(),
            json={"id": bucket, "name": bucket, "public": True},
        )
        # 409/400 "already exists" from a parallel request is fine.
        if r.status_code >= 400 and "exist" not in r.text.lower():
            logger.error("Could not create storage bucket %s: %s %s", bucket, r.status_code, r.text[:300])
            return
    _bucket_checked = True


async def _save_to_supabase(filename: str, content: bytes, content_type: str) -> str:
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET
    async with httpx.AsyncClient(timeout=30) as client:
        await _ensure_bucket(client)
        r = await client.post(
            f"{base}/storage/v1/object/{bucket}/{filename}",
            headers={**_headers(), "Content-Type": content_type, "x-upsert": "false"},
            content=content,
        )
    if r.status_code >= 400:
        logger.error("Storage upload failed: %s %s", r.status_code, r.text[:300])
        raise HTTPException(status_code=502, detail="Couldn't save your photo right now. Please try again.")
    return f"{base}/storage/v1/object/public/{bucket}/{filename}"


async def save_upload(file: UploadFile) -> str:
    """Save an uploaded file and return the URL to store for it: a full
    https URL on Supabase Storage, or "/uploads/<name>" on local disk."""
    ext = (os.path.splitext(file.filename or "image.jpg")[1] or ".jpg").lower()
    filename = f"{uuid.uuid4().hex}{ext}"
    content = await file.read()

    if _supabase_enabled():
        content_type = file.content_type or _CONTENT_TYPES.get(ext, "application/octet-stream")
        return await _save_to_supabase(filename, content, content_type)

    os.makedirs(UPLOADS_DIR, exist_ok=True)
    with open(os.path.join(UPLOADS_DIR, filename), "wb") as f:
        f.write(content)
    # Served by the StaticFiles mount in main.py
    return f"/uploads/{filename}"
