from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.public import public_profile
from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.provider_profile import ProviderProfile
from app.models.user import User
from app.models.provider_verification import ProviderVerification
from app.schemas.provider_profile import ProviderProfileData, ProviderProfileUpdate
from app.services.provider_account import lock_provider, provider_profile_for, require_provider

router = APIRouter(prefix="/provider-profile", tags=["Provider Profile"])


def owner_profile(user: User, profile: ProviderProfile | None):
    phone = (user.phone or "").strip() or ((profile.whatsapp or "").strip() if profile else "")
    return {
        "phone": phone,
        "profile": {
            "id": profile.id, "business_name": profile.business_name, "about": profile.about,
            "experience_years": profile.experience_years, "languages": profile.languages,
            "address": profile.address, "is_verified": profile.is_verified,
            "is_available": bool(user.is_available and profile.is_available is not False),
        } if profile else None,
    }


def save_profile(db: Session, user: User, fields: dict, phone: str | None = None):
    profile = provider_profile_for(db, user.id)
    if profile is None:
        verification = db.get(ProviderVerification, user.id)
        profile = ProviderProfile(user_id=user.id, is_verified=bool(verification and verification.status == "approved"))
        db.add(profile)
    for name, value in fields.items():
        setattr(profile, name, value)
    if phone is not None:
        user.phone = phone
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "That phone number is already in use") from error
    return profile


@router.get("/me")
def get_my_profile(response: Response, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_provider(current_user)
    response.headers["Cache-Control"] = "private, no-store"
    return owner_profile(current_user, provider_profile_for(db, current_user.id))


@router.put("/me")
def put_my_profile(
    data: ProviderProfileUpdate, response: Response, current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = lock_provider(db, current_user)
    profile = save_profile(db, user, data.model_dump(exclude={"phone"}), data.phone)
    response.headers["Cache-Control"] = "private, no-store"
    return owner_profile(user, profile)


@router.patch("/availability")
def update_availability(
    available: bool, current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    user = lock_provider(db, current_user)
    profile = provider_profile_for(db, user.id)
    if profile is None:
        raise HTTPException(409, "Complete your provider profile first")
    user.is_available = profile.is_available = available
    db.commit()
    return {"is_available": available}


@router.post("/create")
def create_profile(
    business_name: str, about: str, whatsapp: str, experience_years: int, languages: str, address: str,
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    user = lock_provider(db, current_user)
    try:
        data = ProviderProfileData(business_name=business_name, about=about, experience_years=experience_years,
                                   languages=languages, address=address)
        if whatsapp.strip():
            data_with_phone = ProviderProfileUpdate(**data.model_dump(), phone=whatsapp)
            whatsapp = data_with_phone.phone
    except ValidationError as error:
        raise HTTPException(422, "Enter valid provider profile details") from error
    profile = save_profile(db, user, {**data.model_dump(), "whatsapp": whatsapp.strip()})
    return public_profile(profile)


@router.get("/{user_id}")
def get_profile(user_id: int, db: Session = Depends(get_db)):
    profile = provider_profile_for(db, user_id)
    return public_profile(profile) if profile else None
