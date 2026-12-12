from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.job import Job
from app.models.posting import Posting
from app.models.user import User
from app.schemas.job import JobPost
from app.schemas.posting import PostingForm


def create_customer_posting(db: Session, user: User, form: PostingForm) -> Posting:
    if user.role != "customer":
        raise HTTPException(403, "Only customers can post jobs")
    job = Job(customer_id=user.id, status="pending_review", **form.model_dump(include=set(JobPost.model_fields)))
    db.add(job)
    db.flush()
    posting = Posting(owner_id=user.id, kind="customer", job_id=job.id, details=form.model_dump())
    db.add(posting)
    return posting


def public_posting_details(details: dict | None) -> dict:
    fields = ("availability", "languages", "minimum_booking", "experience_years", "sub_district",
              "service_radius_km", "workday_start", "workday_end", "response_time_minutes", "emergency_service")
    return {key: details[key] for key in fields if details and details.get(key) is not None}


def public_service_posting_details(db: Session, service_id: int) -> dict:
    details = db.scalar(select(Posting.details).where(Posting.service_id == service_id))
    return public_posting_details(details)
