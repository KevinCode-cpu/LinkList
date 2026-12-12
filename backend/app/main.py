from pathlib import Path
import re

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from app.core.database import DATABASE_SCHEMA, engine
from app.core.migrate import prepare_database
from app.api import otp
from app.models.provider_profile import ProviderProfile
from app.api import provider_profiles
from app.api import public
from app.api import saved_providers
# import models
from app.api import applications
from app.api import reviews
from app.models.user import User
from app.models.service import Service
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.review import Review
from app.models.availability import Availability
from app.models.notification import Notification
from app.models.transaction import Transaction
from app.api import callbacks
from app.models.saved_provider import SavedProvider
from app.api import recently_viewed
# import routers
from app.api import auth
from app.api import users
from app.api import services
from app.api import jobs
from app.api import applications
from app.api import reviews
from app.api import otp
from app.api import auth, users, services, jobs
from app.api import providers
from app.models.callback_request import CallbackRequest
from app.api import dashboard
from app.api import demo_providers
from app.api import profile
from app.api import verification
from app.api import postings

app = FastAPI(
    title="LinkList API",
    swagger_ui_parameters={"persistAuthorization": True}
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # later restrict to frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    prepare_database()

app.include_router(applications.router)
app.include_router(reviews.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(services.router)
app.include_router(jobs.router)
app.include_router(otp.router)
app.include_router(provider_profiles.router)
app.include_router(public.router)
app.include_router(providers.router)
app.include_router(callbacks.router)
app.include_router(
    dashboard.router
)
app.include_router(saved_providers.router)
app.include_router(recently_viewed.router)
app.include_router(
    demo_providers.router
)
app.include_router(profile.router)
app.include_router(verification.router)
app.include_router(postings.router)

frontend_dist = Path(__file__).resolve().parents[2] / "Frontend" / "dist"
frontend_index = frontend_dist / "index.html"
frontend_pages = {
    "account", "login", "signup", "provider-dashboard", "provider-setup", "post-job", "profile",
    "provider-verification", "admin-dashboard", "admin-document", "jobs-board", "my-reviews", "job-submissions",
    "my-requests", "saved-providers", "customer-dashboard", "home-daily-life",
    "event-occasion", "transport-logistics", "construction-labour", "rental-resources",
    "commercial-business", "rural-semi-urban", "personal-care", "utility-government",
}
frontend_detail_page = re.compile(r"(?:category|provider|example-provider|service|job-submissions)/[^/]+")


def frontend_page():
    return FileResponse(frontend_index, headers={"Cache-Control": "no-cache", "Vary": "Accept"})


@app.get("/")
def home(request: Request, response: Response):
    if frontend_index.is_file() and "text/html" in request.headers.get("accept", ""):
        return frontend_page()
    response.headers["Vary"] = "Accept"
    return {"message": "LinkList API running"}


@app.get("/healthz")
def readiness():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "ok", "storage": "supabase" if DATABASE_SCHEMA else engine.dialect.name}


if frontend_index.is_file():
    app.mount("/assets", StaticFiles(directory=frontend_dist / "assets"), name="frontend-assets")

    @app.get("/provider-default.png", include_in_schema=False)
    def default_provider_image():
        return FileResponse(frontend_dist / "provider-default.png")

    @app.get("/{page:path}", include_in_schema=False)
    def serve_frontend_page(page: str, request: Request):
        path = page.rstrip("/")
        if "text/html" in request.headers.get("accept", "") and (
            path in frontend_pages or frontend_detail_page.fullmatch(path)
        ):
            return frontend_page()
        raise HTTPException(status_code=404)
