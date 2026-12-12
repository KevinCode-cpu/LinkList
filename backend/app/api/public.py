from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.security import get_current_user, security
from app.models.callback_request import CallbackRequest
from app.models.provider_profile import ProviderProfile
from app.models.service import Service
from app.models.user import User
from app.services.callback_contact import provider_contact_number
from app.services.catalog import service_label
from app.services.postings import public_service_posting_details

router = APIRouter(prefix="/public", tags=["Public"])


def public_profile(profile: ProviderProfile | None):
    if profile is None:
        return {"whatsapp": None}
    return {
        "id": profile.id, "user_id": profile.user_id, "business_name": profile.business_name,
        "about": profile.about, "experience_years": profile.experience_years,
        "languages": profile.languages, "is_available": profile.is_available,
        "profile_image": profile.profile_image, "is_demo": profile.is_demo,
        "is_verified": profile.is_verified, "jobs_completed": profile.jobs_completed,
        "response_rate": profile.response_rate, "whatsapp": None,
    }


@router.get("/service/{service_id}")
def public_service_details(
    service_id: int,
    response: Response,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    response.headers["Cache-Control"] = "private, no-store"
    service = db.get(Service, service_id)
    if service is None:
        raise HTTPException(404, "Service not found")
    provider = db.get(User, service.provider_id)
    if provider is None:
        raise HTTPException(404, "Provider not found")

    data = public_profile(db.scalar(select(ProviderProfile).where(
        ProviderProfile.user_id == provider.id,
    ).order_by(ProviderProfile.id).limit(1)))
    data.update({
        "hourly_rate": service.hourly_rate, "locality": service.locality,
        "district": service.district, "state": service.state,
    })
    if credentials:
        try:
            user = get_current_user(credentials, db)
        except HTTPException as exc:
            if exc.status_code != 401:
                raise
        else:
            if user.role == "customer" and provider.role == "provider":
                data["whatsapp"] = db.scalar(select(provider_contact_number()).join(
                    CallbackRequest, CallbackRequest.provider_id == User.id,
                ).where(
                    User.id == provider.id, CallbackRequest.customer_id == user.id,
                    CallbackRequest.status == "accepted",
                ).limit(1))

    return {
        "id": service.id, "title": service.title, "average_rating": service.average_rating,
        "category_label": service_label(service.category), "details": public_service_posting_details(db, service.id),
        "total_reviews": service.total_reviews, "service": service, "profile": data,
        "provider": {
            "id": provider.id, "full_name": provider.full_name, "role": provider.role,
            "is_verified": provider.is_verified, "is_available": provider.is_available,
            "profile_image": provider.profile_image,
        },
    }
