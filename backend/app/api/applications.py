from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import require_customer, require_provider
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.provider_profile import ProviderProfile
from app.models.user import User
from app.schemas.job import JobApply

router = APIRouter(prefix="/applications", tags=["Job applications"])


@router.post("/apply", status_code=201)
def apply_job(job_id: int, data: JobApply, user: User = Depends(require_provider), db: Session = Depends(get_db)):
    if not db.scalar(select(ProviderProfile.id).where(
        ProviderProfile.user_id == user.id, ProviderProfile.is_demo.is_not(True),
    ).limit(1)):
        raise HTTPException(409, "Create your business profile before applying")
    job = db.scalar(select(Job).where(Job.id == job_id).with_for_update())
    if job is None or job.status != "open":
        raise HTTPException(404, "This job is no longer open")
    existing = db.scalar(select(JobApplication.id).where(
        JobApplication.job_id == job_id, JobApplication.provider_id == user.id,
    ).limit(1))
    if existing:
        raise HTTPException(409, "You have already applied")
    entry = JobApplication(job_id=job_id, provider_id=user.id, **data.model_dump())
    db.add(entry)
    db.commit()
    return {"id": entry.id, "status": entry.status}


@router.get("/job/{job_id}")
def job_applications(job_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    if not db.scalar(select(Job.id).where(Job.id == job_id, Job.customer_id == user.id)):
        raise HTTPException(404, "Job not found")
    rows = db.execute(select(JobApplication, User.full_name).join(User, User.id == JobApplication.provider_id)
                      .where(JobApplication.job_id == job_id).order_by(JobApplication.id.desc()))
    return [
        {"id": entry.id, "provider_id": entry.provider_id, "provider_name": name,
         "message": entry.message, "proposed_price": entry.proposed_price, "status": entry.status}
        for entry, name in rows
    ]


@router.get("/mine")
def my_applications(user: User = Depends(require_provider), db: Session = Depends(get_db)):
    rows = db.execute(select(JobApplication, Job.title).join(Job, Job.id == JobApplication.job_id)
                      .where(JobApplication.provider_id == user.id).order_by(JobApplication.id.desc()))
    return [{"id": entry.id, "job_id": entry.job_id, "title": title, "status": entry.status,
             "proposed_price": entry.proposed_price} for entry, title in rows]


@router.post("/accept")
def accept_application(application_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    entry = db.scalar(select(JobApplication).join(Job, Job.id == JobApplication.job_id).where(
        JobApplication.id == application_id, Job.customer_id == user.id,
    ))
    if entry is None:
        raise HTTPException(404, "Application not found")
    job = db.scalar(select(Job).where(Job.id == entry.job_id).with_for_update())
    db.refresh(entry)
    if entry.status == "accepted":
        return {"status": "accepted"}
    if job.status != "open" or entry.status != "pending":
        raise HTTPException(409, "This application can no longer be accepted")
    db.execute(update(JobApplication).where(
        JobApplication.job_id == job.id, JobApplication.id != entry.id, JobApplication.status == "pending",
    ).values(status="rejected"))
    entry.status = "accepted"
    job.status = "assigned"
    db.commit()
    return {"status": "accepted"}
