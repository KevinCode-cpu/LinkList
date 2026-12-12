from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.provider_verification import ProviderVerification
from app.models.service import Service
from app.schemas.service import ServiceCreate
from app.services.callback_contact import provider_contact_number
from app.services.catalog import SERVICES, canonical_service_key
from app.services.provider_account import lock_provider, provider_profile_for, require_provider

router = APIRouter(prefix="/services", tags=["Services"])


@router.get("/catalog")
def service_catalog():
    return [{"group": group, "key": key, "label": label} for group, key, label in SERVICES]


def stage_service(db: Session, user: User, service: ServiceCreate, *, reuse_identical: bool = True) -> int:
    verification = db.get(ProviderVerification, user.id)
    if verification is None or verification.status != "approved":
        raise HTTPException(403, "Admin approval is required before publishing a service")
    profile = provider_profile_for(db, user.id)
    if not profile or not (profile.business_name or "").strip() or not db.scalar(
        select(provider_contact_number()).where(User.id == user.id)
    ):
        raise HTTPException(409, "Complete your provider profile before publishing a service")

    key = canonical_service_key(service.category)
    if key is None:
        raise HTTPException(422, "Choose a service from the LinkList catalog")
    fields = {**service.model_dump(), "category": key, "provider_id": user.id}
    # The provider row lock serializes repeated submits for the same account.
    service_id = db.scalar(select(Service.id).filter_by(**fields).order_by(Service.id).limit(1)) if reuse_identical else None
    if service_id is None:
        listing = Service(**fields)
        db.add(listing)
        db.flush()
        service_id = listing.id
    return service_id


@router.post("/create")
def create_service(service: ServiceCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    service_id = stage_service(db, lock_provider(db, current_user), service)
    db.commit()
    return {"id": service_id, "message": "Service published successfully"}


@router.get("/provider-dashboard")
def provider_dashboard(
    response: Response, provider_id: int | None = None, current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = require_provider(current_user)
    if provider_id is not None and provider_id != user.id:
        raise HTTPException(403, "You can only view your own listings here")
    response.headers["Cache-Control"] = "private, no-store"
    services = db.scalars(select(Service).where(Service.provider_id == user.id).order_by(Service.id.desc())).all()
    return {"total_services": len(services), "services": services}


@router.get("/")
def list_services(db: Session = Depends(get_db)):

    services = db.query(Service).all()

    return services

@router.get("/{service_id}")
def get_single_service(
    service_id: int,
    db: Session = Depends(get_db)
):

    service = db.query(Service).filter(
        Service.id == service_id
    ).first()

    if not service:
        return {
            "message": "Service not found"
        }

    return {
        "id": service.id,
        "title": service.title,
        "description": service.description,
        "category": service.category,
        "hourly_rate": service.hourly_rate,
        "experience_years": service.experience_years,
        "average_rating": service.average_rating,
        "total_reviews": service.total_reviews,
        "locality": service.locality,
        "district": service.district,
        "state": service.state
    }
