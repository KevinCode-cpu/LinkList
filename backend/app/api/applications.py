from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.user import User
from app.schemas.job import JobApply

router = APIRouter(prefix="/applications", tags=["Applications"])


@router.post("/apply")
def apply_job(
    job_id: int, provider_id: int, data: JobApply,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    if user.role != "provider" or user.id != provider_id:
        raise HTTPException(403, "Apply using your own provider account")
    job = db.scalar(select(Job).where(Job.id == job_id).with_for_update())
    if job is None or job.status != "open":
        raise HTTPException(404, "Open job not found")
    previous = db.scalar(select(JobApplication.id).where(
        JobApplication.job_id == job_id, JobApplication.provider_id == user.id,
    ).limit(1))
    if previous:
        return {"message": "Applied to job"}

    application = JobApplication(
        job_id=job_id,
        provider_id=provider_id,
        proposed_price=data.proposed_price,
        message=data.message
    )

    db.add(application)
    db.commit()
    db.refresh(application)

    return {"message": "Applied to job"}

@router.post("/accept")
def accept_provider(
    application_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    application = db.get(JobApplication, application_id)
    if application is None or user.role != "customer":
        raise HTTPException(404, "Application not found")
    job = db.scalar(select(Job).where(
        Job.id == application.job_id, Job.customer_id == user.id,
    ).with_for_update())
    if job is None:
        raise HTTPException(404, "Application not found")
    db.refresh(application)
    if application.status == "accepted":
        return {"message": "Provider accepted"}
    if job.status != "open" or application.status != "pending":
        raise HTTPException(409, "This application is no longer open")

    application.status = "accepted"
    job.status = "assigned"
    job.provider_id = application.provider_id
    db.execute(update(JobApplication).where(
        JobApplication.job_id == job.id, JobApplication.id != application.id, JobApplication.status == "pending",
    ).values(status="rejected"))

    db.commit()

    return {"message": "Provider accepted"}
