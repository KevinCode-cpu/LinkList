from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.posting import Posting, PostingFile
from app.models.service import Service
from app.models.user import User
from app.schemas.job import JobCreate, JobResponse
from app.schemas.posting import PostingForm
from app.services.postings import create_customer_posting, public_posting_details

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.post("/post")
def post_job(job: PostingForm, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    posting = create_customer_posting(db, current_user, job)
    db.flush()
    job_id, submission_id = posting.job_id, posting.id
    db.commit()
    return {"id": job_id, "submission_id": submission_id, "status": "pending_review", "message": "Job submitted for review"}


@router.post("/", response_model=JobResponse)
def create_job(job: JobCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "customer":
        raise HTTPException(403, "Only customers can book a service")
    service = db.get(Service, job.service_id)
    if service is None or service.provider_id != job.provider_id:
        raise HTTPException(404, "Service not found")
    booking = Job(customer_id=current_user.id, title=service.title, category=service.category,
                  status="Pending", **job.model_dump())
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@router.get("/board")
def job_board(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role != "provider":
        raise HTTPException(403, "A provider account is required")
    response.headers["Cache-Control"] = "private, no-store"
    applications = select(JobApplication.status).where(
        JobApplication.job_id == Job.id, JobApplication.provider_id == user.id,
    ).order_by(JobApplication.id.desc()).limit(1).correlate(Job).scalar_subquery()
    rows = db.execute(select(Job, applications, Posting.details).outerjoin(Posting, Posting.job_id == Job.id).where(
        (Job.status == "open") | (Job.provider_id == user.id) | applications.is_not(None),
    ).order_by(Job.id.desc()).limit(100))
    return [
        {"id": job.id, "title": job.title, "description": job.description, "category": job.category,
         "locality": job.locality, "district": job.district, "state": job.state, "budget": job.budget,
         "payment_type": job.payment_type, "status": job.status, "application_status": application_status,
         "requirements": public_posting_details(details)}
        for job, application_status, details in rows
    ]


@router.get("/{job_id}/applications")
def job_applications(job_id: int, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None or job.customer_id != user.id or user.role != "customer":
        raise HTTPException(404, "Job not found")
    response.headers["Cache-Control"] = "private, no-store"
    rows = db.execute(select(JobApplication, User.full_name).join(User, User.id == JobApplication.provider_id).where(
        JobApplication.job_id == job_id,
    ).order_by(JobApplication.id.desc()))
    return [{"id": application.id, "provider_name": name, "price": application.proposed_price,
             "message": application.message, "status": application.status} for application, name in rows]


@router.get("/my-bookings")
def customer_bookings(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    rows = db.execute(select(Job, Posting.id).outerjoin(Posting, Posting.job_id == Job.id).where(
        Job.customer_id == user.id,
    ).order_by(Job.id.desc()))
    return [{**jsonable_encoder(job), "submission_id": posting_id} for job, posting_id in rows]


@router.get("/provider")
def provider_bookings(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return db.scalars(select(Job).where(Job.provider_id == user.id).order_by(Job.id.desc())).all()


@router.patch("/{job_id}")
def update_job_status(job_id: int, status: Literal["cancelled", "completed"],
                      user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.scalar(select(Job).where(Job.id == job_id, Job.customer_id == user.id).with_for_update())
    if job is None or user.role != "customer":
        raise HTTPException(404, "Job not found")
    state = (job.status or "").lower()
    if (status == "cancelled" and state in {"open", "assigned", "pending", "pending_review"}) or (status == "completed" and state == "assigned"):
        job.status = status
        if state == "pending_review":
            posting_id = select(Posting.id).where(Posting.job_id == job.id).scalar_subquery()
            db.execute(update(PostingFile).where(PostingFile.posting_id == posting_id, PostingFile.kind == "identity")
                       .values(content=None))
        db.commit()
        db.refresh(job)
        return job
    raise HTTPException(409, "That status change is unavailable for this job")
