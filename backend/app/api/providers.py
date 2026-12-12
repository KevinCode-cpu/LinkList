from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.api.public import public_profile
from app.models.demo_provider import DemoProvider
from app.core.config import get_db
from app.models.service import Service
from app.models.provider_profile import ProviderProfile
from app.models.user import User
from app.models.posting import Posting
from app.services.category_mapper import CATEGORY_MAP, normalize_category
from app.services.catalog import SERVICES, canonical_service_key, normalize_service_key, service_terms
from app.services.provider_account import provider_profile_for
from app.services.postings import public_posting_details

router = APIRouter(
    prefix="/providers",
    tags=["Providers"]
)

@router.get("/category/{category}")
def get_providers_by_category(
    category: str,
    db: Session = Depends(get_db)
):

    demo_providers = db.query(
        DemoProvider
    ).filter(
        DemoProvider.category.ilike(category)
    ).all()

    providers = []

    for provider in demo_providers:

        providers.append({

            "provider_id":
            provider.id,

            "business_name":
            provider.display_name,

            "experience":
            provider.experience,

            "hourly_rate":
            provider.hourly_rate,

            "rating":
            provider.rating,

            "profile_image":
            provider.profile_image,

            "district":
            provider.district,

            "state":
            provider.state,

            "is_available":
            provider.is_available

        })
    
    return providers


@router.get("/listings/{category}")
def list_provider_cards(category: str, service_key: str | None = None, db: Session = Depends(get_db)):
    category = category.strip().lower()
    entries = [(key, label) for group, key, label in SERVICES if group == category]
    if service_key:
        entries = [(key, label) for key, label in entries if key == normalize_service_key(service_key)]
        if not entries:
            return []

    categories = {category} if not service_key else set()
    for key, label in entries:
        categories.update(service_terms(key, label))
        categories.add(key.replace("_", "-"))

    profile_id = select(func.max(ProviderProfile.id)).where(
        ProviderProfile.user_id == User.id,
        ProviderProfile.is_demo.is_not(True),
    ).correlate(User).scalar_subquery()
    rows = db.execute(select(Service, ProviderProfile, User).join(
        User, User.id == Service.provider_id,
    ).join(ProviderProfile, ProviderProfile.id == profile_id).where(
        func.lower(func.trim(Service.category)).in_(categories),
    ).order_by(func.coalesce(Service.average_rating, 0).desc(), Service.id))
    return [
        {
            "id": user.id, "service_id": service.id, "business_name": profile.business_name or user.full_name,
            "service_title": service.title,
            "experience": service.experience_years or profile.experience_years,
            "rating": service.average_rating, "hourly_rate": service.hourly_rate,
            "base_price": service.fixed_price, "payment_type": "base" if service.payment_type == "fixed" else "hourly",
            "district": service.district, "state": service.state, "is_verified": profile.is_verified,
            "is_available": bool(user.is_available and profile.is_available is not False),
            "jobs_completed": profile.jobs_completed, "response_rate": profile.response_rate,
        }
        for service, profile, user in rows
    ]

@router.get("/match", summary="Find available service providers in your district")
def match_providers(
    category: Annotated[str, Query(min_length=1, max_length=100)],
    district: Annotated[str, Query(min_length=1, max_length=100)],
    db: Session = Depends(get_db),
    max_hourly_rate: Annotated[float | None, Query(gt=0, le=1_000_000)] = None,
    limit: Annotated[int, Query(ge=1, le=25)] = 10,
):
    canonical = canonical_service_key(category) or normalize_category(category)
    categories = {canonical, *CATEGORY_MAP.get(canonical, [])}
    for _, key, label in SERVICES:
        if key == canonical:
            categories.update(service_terms(key, label))
            break
    query = (
        select(Service, ProviderProfile)
        .join(User, User.id == Service.provider_id)
        .join(ProviderProfile, ProviderProfile.user_id == User.id)
        .where(
            func.lower(func.trim(Service.category)).in_(categories),
            func.lower(func.trim(Service.district)) == district.strip().lower(),
            User.is_available.is_(True),
            User.phone.is_not(None),
            User.phone != "",
            ProviderProfile.is_available.is_not(False),
            ProviderProfile.is_demo.is_not(True),
        )
    )
    if max_hourly_rate is not None:
        query = query.where(Service.hourly_rate > 0, Service.hourly_rate <= max_hourly_rate,
                            Service.payment_type.is_distinct_from("fixed"))
    query = query.order_by(
        func.coalesce(Service.average_rating, 0).desc(), func.coalesce(Service.total_reviews, 0).desc(),
        Service.id, ProviderProfile.id,
    ).limit(limit)
    return [
        {
            "provider_id": service.provider_id, "service_id": service.id, "business_name": profile.business_name,
            "title": service.title, "district": service.district, "state": service.state,
            "hourly_rate": service.hourly_rate, "fixed_price": service.fixed_price,
            "rating": service.average_rating, "review_count": service.total_reviews,
        }
        for service, profile in db.execute(query)
    ]


@router.get("/{provider_id}")
def get_provider_details(
    provider_id: int,
    db: Session = Depends(get_db)
):

    profile = provider_profile_for(db, provider_id)

    if not profile:
        return {
            "message": "Provider not found",
            "profile": None,
            "services": [],
        }

    services = db.query(Service).filter(
        Service.provider_id == provider_id
    ).all()
    if not services:
        return {"message": "Provider not found", "profile": None, "services": []}
    details = dict(db.execute(select(Posting.service_id, Posting.details).where(
        Posting.service_id.in_([service.id for service in services]),
    )).all())

    user = db.query(User).filter(
    User.id == provider_id
    ).first()

    return {
    "profile": public_profile(profile),
    "services": [{**jsonable_encoder(service), "details": public_posting_details(details.get(service.id))}
                 for service in services],

    "is_available": (
        user.is_available
        if user
        else False
    ),

    "is_verified":
        profile.is_verified,

    "jobs_completed":
        profile.jobs_completed,

    "response_rate":
        profile.response_rate
      }
