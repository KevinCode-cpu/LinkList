from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import require_customer, require_provider
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.user import User
from app.schemas.job import JobCreate

router = APIRouter(prefix="/jobs", tags=["Job posts"])


def job_card(job):
    return {field: getattr(job, field) for field in ("id", "title", "description", "category", "budget", "district", "state", "status")}


@router.post("/post", status_code=201)
@router.post("/", status_code=201)
def post_job(data: JobCreate, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    job = Job(customer_id=user.id, **data.model_dump(), status="open")
    db.add(job)
    db.commit()
    return job_card(job)


@router.get("/mine")
def my_jobs(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return [job_card(job) for job in db.scalars(select(Job).where(Job.customer_id == user.id).order_by(Job.id.desc()))]


@router.get("/")
def open_jobs(_user: User = Depends(require_provider), db: Session = Depends(get_db)):
    return [job_card(job) for job in db.scalars(
        select(Job).where(Job.status == "open").order_by(Job.id.desc()).limit(100)
    )]


@router.patch("/{job_id}/close")
def close_job(job_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    job = db.scalar(select(Job).where(Job.id == job_id, Job.customer_id == user.id).with_for_update())
    if job is None:
        raise HTTPException(404, "Job not found")
    if job.status == "open":
        job.status = "closed"
        db.execute(update(JobApplication).where(
            JobApplication.job_id == job.id, JobApplication.status == "pending",
        ).values(status="closed"))
        db.commit()
    return job_card(job)
