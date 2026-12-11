from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.api.public import public_profile
from app.models.demo_provider import DemoProvider
from app.core.config import get_db
from app.models.service import Service
from app.models.provider_profile import ProviderProfile
from app.models.user import User
from app.services.category_mapper import CATEGORY_MAP, normalize_category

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
            provider.business_name,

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

@router.get("/match", summary="Find available service providers in your district")
def match_providers(
    category: Annotated[str, Query(min_length=1, max_length=100)],
    district: Annotated[str, Query(min_length=1, max_length=100)],
    db: Session = Depends(get_db),
    max_hourly_rate: Annotated[float | None, Query(gt=0, le=1_000_000)] = None,
    limit: Annotated[int, Query(ge=1, le=25)] = 10,
):
    canonical = normalize_category(category)
    categories = CATEGORY_MAP.get(canonical, [canonical])
    query = (
        select(Service, ProviderProfile)
        .join(User, User.id == Service.provider_id)
        .join(ProviderProfile, ProviderProfile.user_id == User.id)
        .where(
            func.lower(func.trim(Service.category)).in_(categories),
            func.lower(func.trim(Service.district)) == district.strip().lower(),
            User.role == "provider",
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

    profile = db.query(
        ProviderProfile
    ).filter(
        ProviderProfile.user_id == provider_id
    ).first()

    if not profile:
        return {
            "message": "Provider not found",
            "profile": None,
            "services": [],
        }

    services = db.query(Service).filter(
        Service.provider_id == provider_id
    ).all()

    user = db.query(User).filter(
    User.id == provider_id
    ).first()

    return {
    "profile": public_profile(profile),
    "services": services,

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
