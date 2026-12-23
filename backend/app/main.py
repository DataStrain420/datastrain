import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, engine
from app.services import demo_data  # noqa: F401  (registers the demo-data filter)
from app.services.demo_server import demo_server
from app.services.image_service import UPLOADS_DIR


logger = logging.getLogger("datastrain")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create any missing tables on startup (SQLite dev and preview Postgres).
    # In real prod, set AUTO_CREATE_TABLES=false and let alembic own the schema.
    # A failure here used to crash the process, so Railway showed only
    # "Application failed to respond". Log it and keep serving instead, so
    # /api/v1/health/db can report what is wrong with the database.
    if settings.AUTO_CREATE_TABLES:
        from app import models  # noqa: F401

        try:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
        except Exception:
            logger.exception("Startup create_all failed; continuing without it")
    if settings.DEMO_MODE:
        from app.services.demo_seed import seed_demo

        await seed_demo()
    # One-off (idempotent) rewrite of older review words, e.g. "Chill" ->
    # "Relaxed", so the strain filters find every review.
    try:
        from app.database import async_session
        from app.services.vocab import normalize_review_words

        async with async_session() as db:
            await normalize_review_words(db)
    except Exception:
        logger.exception("Startup word normalization failed; continuing without it")
    yield
    await demo_server.stop()


app = FastAPI(
    title="DataStrain API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # X-Total-Count is set by paginated list endpoints so the frontend can
    # render "Page N of M" controls. Browsers block reading custom headers
    # unless the server explicitly exposes them.
    expose_headers=["X-Total-Count"],
)

# Serve uploaded images in dev
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")


# ─── Health check ─────────────────────────────────────────────────────────────


@app.get("/api/v1/health")
async def health_check():
    return {"status": "ok"}


@app.get("/api/v1/health/db")
async def health_db():
    """Checks the database connection. On failure returns only the error's
    type and a trimmed message, never the connection string."""
    from sqlalchemy import text

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ok"}
    except Exception as exc:  # noqa: BLE001
        msg = str(exc).replace(settings.DATABASE_URL, "<DATABASE_URL>")
        return JSONResponse(
            status_code=503,
            content={"status": "error", "error": type(exc).__name__, "detail": msg[:300]},
        )


# ─── Routers ──────────────────────────────────────────────────────────────────

from app.routers import admin, batches, clinics, companies, contact, demo, early_access, gear, growers, library, pharmacies, reports, reviews, search, stats, strains, users  # noqa: E402

app.include_router(users.router, prefix="/api/v1")
app.include_router(strains.router, prefix="/api/v1")
app.include_router(batches.router, prefix="/api/v1")
app.include_router(growers.router, prefix="/api/v1")
app.include_router(reviews.router, prefix="/api/v1")
app.include_router(pharmacies.router, prefix="/api/v1")
app.include_router(clinics.router, prefix="/api/v1")
app.include_router(library.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(companies.router, prefix="/api/v1")
app.include_router(search.router, prefix="/api/v1")
app.include_router(stats.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(early_access.router, prefix="/api/v1")
app.include_router(contact.router, prefix="/api/v1")
app.include_router(gear.router, prefix="/api/v1")

if settings.DEMO_MODE:
    app.include_router(demo.visitors_router, prefix="/api/v1")
elif settings.DEMO_ENABLED:
    app.include_router(demo.router, prefix="/api/v1")
    app.include_router(demo.proxy_router)
