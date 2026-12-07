from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.providers import provider_query, provider_summary
from app.core.config import get_db
from app.models.service import Service
from app.models.user import User

router = APIRouter(prefix="/public", tags=["Public services"])


@router.get("/service/{service_id}")
def public_service_details(service_id: int, db: Session = Depends(get_db)):
    row = db.execute(
        provider_query().add_columns(Service).join(Service, Service.provider_id == User.id).where(Service.id == service_id)
    ).first()
    if row is None:
        raise HTTPException(404, "Service not found")
    profile, user, service = row
    return {"service": service, "provider": provider_summary(profile, user)}
