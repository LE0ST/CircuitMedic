"""Single-process, same-origin entry point. Never serve the repository root."""
import logging
import os
from contextvars import ContextVar
from pathlib import Path
from secrets import token_urlsafe
from time import monotonic

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from apps.api import main
from circuitmedic.lab import Lab, LabError

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "apps/web/dist"
INDEX = DIST / "index.html"
LOCAL = os.environ.get("CM_LOCAL_HTTP") == "1"
COOKIE = "cm-local" if LOCAL else "__Host-cm"
owner = ContextVar("owner")
TTL = 3600
MAX_SESSIONS = 512


class BrowserLab(Lab):
    """Bounded single-worker store. Both API versions use the same ownership check."""

    def __init__(self):
        super().__init__()
        self.access = {}

    def create(self, mode):
        state = super().create(mode)
        sid = state["session_id"]
        with self.lock:
            now = monotonic()
            for old, (_, stamp) in list(self.access.items()):
                if now - stamp >= TTL:
                    del self.access[old], self.sessions[old]
            if len(self.access) >= MAX_SESSIONS:
                old = min(self.access, key=lambda key: self.access[key][1])
                del self.access[old], self.sessions[old]
            self.access[sid] = (owner.get(), now)
        return state

    def get(self, session_id):
        sid = str(session_id)
        with self.lock:
            now = monotonic()
            key, stamp = self.access.get(sid, (None, 0))
            if key != owner.get() or now - stamp >= TTL:
                raise LabError("SESSION_NOT_FOUND", "Session not found. Start a new session.", 404)
            self.access[sid] = (key, now)
            return self.sessions[sid]


main.lab = main.education.state.lab = BrowserLab()
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
log = logging.getLogger("uvicorn.error")


@app.middleware("http")
async def protect(request: Request, call_next):
    path = request.url.path
    if request.method == "POST":
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "Cross-site request denied"}, 403)
        length = request.headers.get("content-length", "")
        if not length.isdigit() or len(length) > 5 or int(length) > 8192:
            return JSONResponse({"detail": "Small fixed-length body required"}, 413)
    if path.rstrip("/").endswith(("/docs", "/redoc", "/docs/oauth2-redirect")):
        return JSONResponse({"detail": "Not found"}, 404)
    key = request.cookies.get(COOKIE)
    new = not key or len(key) != 43
    if new:
        key = token_urlsafe(32)
    token = owner.set(key)
    try:
        response = await call_next(request)
    finally:
        owner.reset(token)
    if new and (path == "/" or response.status_code == 201):
        response.set_cookie(COOKIE, key, secure=not LOCAL, httponly=True, samesite="strict")
    response.headers["Cache-Control"] = (
        "public, max-age=31536000, immutable" if path.startswith("/assets/")
        and response.status_code == 200 else "no-store"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    )
    if response.status_code >= 500:
        log.error("Service failure (HTTP %s)", response.status_code)
    return response


@app.get("/ready")
def ready():
    try:
        if not INDEX.is_file() or not (DIST / "api-build.txt").is_file():
            raise OSError
        main.reports.results()
    except (LabError, OSError):
        return JSONResponse({"status": "unavailable"}, 503)
    return {"status": "ready"}


@app.get("/")
def home():
    if not (DIST / "api-build.txt").is_file():
        return JSONResponse({"status": "unavailable"}, 503)
    return FileResponse(INDEX)


@app.get("/LICENSE")
def license_file():
    return FileResponse(ROOT / "LICENSE", media_type="text/plain")


@app.get("/THIRD_PARTY_NOTICES.txt")
def notices():
    return FileResponse(DIST / "THIRD_PARTY_NOTICES.txt")


@app.get("/theme-init.js")
def theme():
    return FileResponse(DIST / "theme-init.js", media_type="text/javascript")


@app.get("/favicon.svg")
def icon():
    return FileResponse(DIST / "favicon.svg")


for folder in ("assets", "fonts"):
    app.mount("/" + folder, StaticFiles(directory=DIST / folder))
app.mount("/", main.app)
