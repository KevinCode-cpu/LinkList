from contextlib import asynccontextmanager
from os import getenv
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api import (
    applications, auth, callbacks, dashboard, jobs, profile, provider_profiles,
    providers, public, recently_viewed, reviews, saved_providers, services, users,
)
from app.core.database import engine
from app.core.migrate import prepare_database


@asynccontextmanager
async def lifespan(_app):
    if getenv("RENDER") and not getenv("DATABASE_URL"):
        raise RuntimeError("DATABASE_URL is required on Render")
    prepare_database()
    yield


app = FastAPI(
    title="LinkList API", lifespan=lifespan,
    docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json",
)

for module in (
    auth, callbacks, dashboard, jobs, applications, profile, provider_profiles,
    providers, public, recently_viewed, reviews, saved_providers, services, users,
):
    app.include_router(module.router, prefix="/api")


@app.middleware("http")
async def protect_api(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            allowed_origin = getenv("PUBLIC_ORIGIN")
            try:
                accepted = not origin or (
                    urlsplit(origin).scheme in {"https", "http"}
                    and (origin == allowed_origin if allowed_origin else urlsplit(origin).netloc == request.url.netloc)
                )
            except ValueError:
                accepted = False
            if request.headers.get("sec-fetch-site") == "cross-site" or not accepted:
                return JSONResponse({"detail": "This request must come from LinkList"}, status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
    else:
        response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    if getenv("APP_ENV") == "staging":
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


@app.get("/api/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "ok"}


web_root = Path(getenv("WEB_DIST", str(Path(__file__).resolve().parents[2] / "Frontend" / "dist"))).resolve()
if (web_root / "index.html").is_file():
    if (web_root / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=web_root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        requested = (web_root / path).resolve()
        if requested.is_relative_to(web_root) and requested.is_file():
            return FileResponse(requested)
        if Path(path).suffix:
            return JSONResponse({"detail": "Not found"}, status_code=404)
        return FileResponse(web_root / "index.html", headers={"Cache-Control": "no-cache"})
