from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.public import public_service_details
from app.core.config import get_db
from app.core.dependencies import require_provider
from app.models.provider_profile import ProviderProfile
from app.models.service import Service
from app.models.user import User
from app.schemas.service import ServiceCreate

router = APIRouter(prefix="/services", tags=["Services"])


@router.get("/mine")
def my_services(user: User = Depends(require_provider), db: Session = Depends(get_db)):
    return db.scalars(select(Service).where(Service.provider_id == user.id).order_by(Service.id.desc())).all()


@router.post("/create", status_code=201)
def create_service(data: ServiceCreate, user: User = Depends(require_provider), db: Session = Depends(get_db)):
    if not db.scalar(select(ProviderProfile.id).where(ProviderProfile.user_id == user.id).limit(1)):
        raise HTTPException(409, "Create your provider profile before publishing a service")
    service = Service(provider_id=user.id, **data.model_dump())
    db.add(service)
    db.commit()
    db.refresh(service)
    return service


@router.put("/{service_id}")
def update_service(
    service_id: int, data: ServiceCreate, user: User = Depends(require_provider), db: Session = Depends(get_db),
):
    service = db.scalar(select(Service).where(Service.id == service_id, Service.provider_id == user.id))
    if service is None:
        raise HTTPException(404, "Service not found")
    for field, value in data.model_dump().items():
        setattr(service, field, value)
    db.commit()
    db.refresh(service)
    return service


@router.get("/{service_id}")
def get_service(service_id: int, db: Session = Depends(get_db)):
    return public_service_details(service_id, db)["service"]
