"""Runs the business demo as a separate copy of this app.

The demo is a second process with its own throwaway SQLite database, uploads
folder and login key. It is given none of this process's settings, so it has no
way to reach the live database, photo storage or email.

It starts when someone opens a demo link, and stops after an hour without use.
Stopping deletes everything visitors did, so each start is a fresh copy of the
invented data in demo_seed.py. routers/demo.py passes requests on to it.
"""

import asyncio
import hashlib
import hmac
import logging
import os
import secrets
import shutil
import socket
import sys
import tempfile
import time

import httpx

from app.config import settings

logger = logging.getLogger("datastrain.demo")

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IDLE_STOP_S = 60 * 60
START_TIMEOUT_S = 60
# The only settings copied from this process: what Python needs to run at all.
_KEPT_ENV = ("PATH", "LANG", "LC_ALL", "LD_LIBRARY_PATH", "SYSTEMROOT")


def sign_demo_key(expires: int) -> str:
    """The secret part of a demo link: when it ends, and a signature."""
    mac = hmac.new(settings.SECRET_KEY.encode(), f"demo-link:{expires}".encode(), hashlib.sha256)
    return f"{expires}.{mac.hexdigest()[:40]}"


def demo_key_expiry(key: str) -> int | None:
    """When a demo link ends, or None if it is wrong or already over."""
    head = key.partition(".")[0]
    if not (head.isascii() and head.isdigit() and len(head) <= 12):
        return None
    expires = int(head)
    if not hmac.compare_digest(sign_demo_key(expires).encode(), key.encode()):
        return None
    return expires if expires > time.time() else None


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class DemoServer:
    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._process: asyncio.subprocess.Process | None = None
        self._folder: str | None = None
        self._idle_task: asyncio.Task | None = None
        self._last_used = 0.0
        self.client: httpx.AsyncClient | None = None

    @property
    def running(self) -> bool:
        return self.client is not None and self._process is not None and self._process.returncode is None

    def touch(self) -> None:
        self._last_used = time.monotonic()

    async def ensure_started(self) -> None:
        async with self._lock:
            self.touch()
            if self.running:
                return
            await self._cleanup()
            try:
                await self._start()
            except BaseException:
                await self._cleanup()
                raise
            self.touch()
            if self._idle_task is None or self._idle_task.done():
                self._idle_task = asyncio.create_task(self._stop_when_idle())

    async def _start(self) -> None:
        self._folder = tempfile.mkdtemp(prefix="datastrain-demo-")
        port = _free_port()
        env = {k: os.environ[k] for k in _KEPT_ENV if k in os.environ}
        env |= {
            "PYTHONPATH": BACKEND_DIR,
            "PYTHONUNBUFFERED": "1",
            "DEMO_MODE": "true",
            "DATABASE_URL": f"sqlite+aiosqlite:///{self._folder}/demo.db",
            "UPLOADS_DIR": os.path.join(self._folder, "uploads"),
            # New every time, so a login only ever works on the copy that made
            # it, and never on the live site.
            "SECRET_KEY": secrets.token_urlsafe(48),
        }
        self._process = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "uvicorn", "app.main:app",
            "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning",
            # Not the backend folder: a .env there would hand over live settings.
            cwd=self._folder,
            env=env,
        )
        client = httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{port}", timeout=60, trust_env=False
        )
        try:
            deadline = time.monotonic() + START_TIMEOUT_S
            while True:
                if self._process.returncode is not None:
                    raise RuntimeError(f"Demo stopped while starting ({self._process.returncode})")
                try:
                    if (await client.get("/api/v1/health")).status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                if time.monotonic() > deadline:
                    raise RuntimeError("Demo took too long to start")
                await asyncio.sleep(0.2)
        except BaseException:
            await client.aclose()
            raise
        self.client = client
        logger.info("Business demo started")

    async def _stop_when_idle(self) -> None:
        while True:
            await asyncio.sleep(60)
            async with self._lock:
                if time.monotonic() - self._last_used > IDLE_STOP_S or not self.running:
                    await self._cleanup()
                    return

    async def stop(self) -> None:
        if self._idle_task is not None:
            self._idle_task.cancel()
        async with self._lock:
            await self._cleanup()

    async def _cleanup(self) -> None:
        client, self.client = self.client, None
        process, self._process = self._process, None
        folder, self._folder = self._folder, None
        if client is not None:
            await client.aclose()
        if process is not None and process.returncode is None:
            process.terminate()
            try:
                await asyncio.wait_for(process.wait(), 10)
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
        if folder is not None:
            shutil.rmtree(folder, ignore_errors=True)


demo_server = DemoServer()
