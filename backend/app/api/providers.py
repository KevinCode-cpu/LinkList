from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.provider_profile import ProviderProfile
from app.models.service import Service
from app.models.user import User

router = APIRouter(prefix="/providers", tags=["Providers"])


def provider_query():
    return select(ProviderProfile, User).join(User, ProviderProfile.user_id == User.id).where(
        User.role == "provider", ProviderProfile.is_demo.is_not(True)
    )


def provider_summary(profile, user):
    return {
        "provider_id": user.id, "business_name": profile.business_name,
        "about": profile.about, "languages": profile.languages, "experience": profile.experience_years,
        "is_available": bool(user.is_available and user.phone), "is_verified": bool(user.is_verified),
    }


@router.get("/category/{category}")
def search_providers(
    category: str, q: str = Query("", max_length=120), district: str = Query("", max_length=100),
    limit: int = Query(24, ge=1, le=100), offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    stmt = provider_query().add_columns(Service).join(Service, Service.provider_id == User.id)
    if category != "all":
        stmt = stmt.where(func.lower(Service.category) == category.lower())
    if q.strip():
        stmt = stmt.where(func.lower(Service.title).contains(q.strip().lower(), autoescape=True))
    if district.strip():
        stmt = stmt.where(func.lower(Service.district).contains(district.strip().lower(), autoescape=True))
    stmt = stmt.order_by(func.coalesce(Service.average_rating, 0).desc(), Service.id).limit(limit).offset(offset)
    return [
        {**provider_summary(profile, user), "service_id": service.id, "service_name": service.title,
         "district": service.district, "state": service.state, "payment_type": service.payment_type,
         "fixed_price": service.fixed_price, "hourly_rate": service.hourly_rate,
         "rating": service.average_rating, "total_reviews": service.total_reviews}
        for profile, user, service in db.execute(stmt)
    ]


@router.get("/{provider_id}")
def get_provider_details(provider_id: int, db: Session = Depends(get_db)):
    row = db.execute(provider_query().where(User.id == provider_id).order_by(ProviderProfile.id)).first()
    if row is None:
        raise HTTPException(404, "Provider not found")
    profile, user = row
    services = db.scalars(select(Service).where(Service.provider_id == user.id).order_by(Service.id)).all()
    return {**provider_summary(profile, user), "services": services}
