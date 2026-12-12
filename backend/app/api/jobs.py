from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.job import Job
from app.models.service import Service
from app.models.user import User
from app.schemas.job import JobCreate, JobResponse

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.post("/", response_model=JobResponse)
def create_job(job: JobCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    service = db.get(Service, job.service_id)
    if service is None or service.provider_id != job.provider_id:
        raise HTTPException(404, "Service not found")
    booking = Job(customer_id=current_user.id, title=service.title, category=service.category,
                  status="Pending", **job.model_dump())
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@router.get("/my-bookings")
def customer_bookings(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return db.scalars(select(Job).where(
        Job.customer_id == user.id, Job.service_id.is_not(None),
    ).order_by(Job.id.desc())).all()


@router.get("/provider")
def provider_bookings(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return db.scalars(select(Job).where(Job.provider_id == user.id, Job.service_id.is_not(None)).order_by(Job.id.desc())).all()


@router.patch("/{job_id}")
def update_job_status(job_id: int, status: Literal["cancelled", "completed"],
                      user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.scalar(select(Job).where(Job.id == job_id, Job.customer_id == user.id, Job.service_id.is_not(None)).with_for_update())
    if job is None:
        raise HTTPException(404, "Job not found")
    state = (job.status or "").lower()
    if (status == "cancelled" and state in {"assigned", "pending"}) or (status == "completed" and state == "assigned"):
        job.status = status
        db.commit()
        db.refresh(job)
        return job
    raise HTTPException(409, "That status change is unavailable for this job")
