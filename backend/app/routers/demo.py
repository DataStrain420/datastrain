"""The business demo: links to it, and the way in.

`router` and `proxy_router` run on the live backend. `visitors_router` runs only
inside the separate demo process (see services/demo_server.py).
"""

import logging
import secrets
import time

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.background import BackgroundTask

from app.auth import create_access_token, get_current_admin
from app.config import settings
from app.database import get_db
from app.schemas.users import TokenResponse, UserResponse
from app.services.demo_server import demo_key_expiry, demo_server, sign_demo_key

logger = logging.getLogger("datastrain.demo")

LINK_OVER = "This demo link has ended. Ask DataStrain for a new one."
# A review has three phone photos.
MAX_BODY_BYTES = 60 * 1024 * 1024

router = APIRouter(prefix="/demo", tags=["demo"])
proxy_router = APIRouter(include_in_schema=False)
visitors_router = APIRouter(prefix="/demo-visitors", include_in_schema=False)


class DemoLinkRequest(BaseModel):
    days: int = Field(default=30, ge=1, le=90)


class DemoLinkResponse(BaseModel):
    url: str
    expires: int  # Unix time


@router.post("/link", response_model=DemoLinkResponse)
async def make_demo_link(body: DemoLinkRequest, _admin: dict = Depends(get_current_admin)):
    """Admin-only: a private link that opens the demo until it ends. Links
    aren't stored, so one can't be switched off early."""
    expires = int(time.time()) + body.days * 86400
    url = f"{settings.SITE_URL.rstrip('/')}/demo?key={sign_demo_key(expires)}"
    return DemoLinkResponse(url=url, expires=expires)


class DemoSessionRequest(BaseModel):
    key: str = Field(max_length=100)


class DemoSessionResponse(TokenResponse):
    expires: int


@router.post("/session", response_model=DemoSessionResponse)
async def start_demo_session(body: DemoSessionRequest):
    """Start the demo if it isn't running, and sign this visitor in to a new
    made-up patient account on it."""
    expires = demo_key_expiry(body.key)
    if expires is None:
        raise HTTPException(status_code=403, detail=LINK_OVER)
    try:
        await demo_server.ensure_started()
        r = await demo_server.client.post("/api/v1/demo-visitors")
        r.raise_for_status()
    except (httpx.HTTPError, RuntimeError, OSError, AttributeError):
        logger.exception("Couldn't start the business demo")
        raise HTTPException(status_code=503, detail="The demo couldn't start. Please try again in a minute.")
    return DemoSessionResponse(**r.json(), expires=expires)


# The page asks for a new session when it gets a 401.
_RESTARTED = HTTPException(status_code=401, detail="The demo has restarted. Please open it again.")


async def _pass_on(request: Request, path: str) -> StreamingResponse:
    if not demo_server.running:
        raise _RESTARTED
    demo_server.touch()
    client = demo_server.client
    headers = {
        k: request.headers[k]
        for k in ("authorization", "content-type", "content-length", "accept")
        if k in request.headers
    }
    upstream = client.build_request(
        request.method,
        httpx.URL(path=path, query=request.url.query.encode()),
        headers=headers,
        content=request.stream() if "content-length" in headers else None,
    )
    try:
        r = await client.send(upstream, stream=True)
    except httpx.ConnectError:
        raise _RESTARTED
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="The demo didn't answer. Please try again.")
    out = {
        k: r.headers[k] for k in ("content-type", "content-length", "x-total-count") if k in r.headers
    }
    if "location" in r.headers:
        # FastAPI's trailing-slash redirects name the demo's internal address.
        out["location"] = "/demo" + httpx.URL(r.headers["location"]).raw_path.decode()
    return StreamingResponse(
        r.aiter_raw(), status_code=r.status_code, headers=out, background=BackgroundTask(r.aclose)
    )


@proxy_router.api_route("/demo/api/v1/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def demo_api(path: str, request: Request, x_demo_key: str = Header(default="")):
    if demo_key_expiry(x_demo_key) is None:
        raise HTTPException(status_code=403, detail=LINK_OVER)
    if path.strip("/").startswith("demo-visitors"):
        raise HTTPException(status_code=404, detail="Not found")
    if "transfer-encoding" in request.headers:
        raise HTTPException(status_code=411, detail="Length required")
    size = request.headers.get("content-length", "0")
    if not size.isdigit() or int(size) > MAX_BODY_BYTES:
        raise HTTPException(status_code=413, detail="Those photos are too large. Please choose smaller ones.")
    return await _pass_on(request, f"/api/v1/{path}")


@proxy_router.get("/demo/uploads/{name}")
async def demo_upload(name: str, request: Request):
    """Photos added in the demo. No key, because <img> can't send one."""
    response = await _pass_on(request, f"/uploads/{name}")
    # Visitors choose these files, so never let one run as a page here.
    response.headers["Content-Security-Policy"] = "sandbox; default-src 'none'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@visitors_router.post("", response_model=TokenResponse)
async def create_visitor(db: AsyncSession = Depends(get_db)):
    """A new patient account for one visitor, so people trying the demo at the
    same time don't see each other's profile and drafts."""
    from app.services.demo_seed import add_visitor

    user = await add_visitor(db, f"demo_{secrets.token_hex(3)}")
    return TokenResponse(
        access_token=create_access_token({"sub": str(user.id)}),
        user=UserResponse.model_validate(user),
    )
