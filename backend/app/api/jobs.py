from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.service import Service
from app.models.user import User
from app.schemas.job import JobCreate, JobPost, JobResponse

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.post("/post")
def post_job(job: JobPost, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "customer":
        raise HTTPException(403, "Only customers can post jobs")
    new_job = Job(customer_id=current_user.id, **job.model_dump())
    db.add(new_job)
    db.flush()
    job_id = new_job.id
    db.commit()
    return {"id": job_id, "message": "Job posted successfully"}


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
    rows = db.execute(select(Job, applications).where(
        (Job.status == "open") | (Job.provider_id == user.id) | applications.is_not(None),
    ).order_by(Job.id.desc()).limit(100))
    return [
        {"id": job.id, "title": job.title, "description": job.description, "category": job.category,
         "locality": job.locality, "district": job.district, "state": job.state, "budget": job.budget,
         "payment_type": job.payment_type, "status": job.status, "application_status": application_status}
        for job, application_status in rows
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
    return db.scalars(select(Job).where(Job.customer_id == user.id).order_by(Job.id.desc())).all()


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
    if status == "cancelled" and state in {"open", "assigned", "pending"} or status == "completed" and state == "assigned":
        job.status = status
        db.commit()
        db.refresh(job)
        return job
    raise HTTPException(409, "That status change is unavailable for this job")
