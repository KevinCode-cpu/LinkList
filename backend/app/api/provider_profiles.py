from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.providers import provider_query, provider_summary
from app.core.config import get_db
from app.core.dependencies import require_provider
from app.models.provider_profile import ProviderProfile
from app.models.user import User

router = APIRouter(prefix="/provider-profile", tags=["Provider profiles"])


class ProfileInput(BaseModel):
    business_name: str = Field(min_length=2, max_length=100)
    about: str = Field(default="", max_length=1000)
    experience_years: int = Field(ge=0, le=80)
    languages: str = Field(default="", max_length=200)


@router.get("/me")
def my_provider_profile(user: User = Depends(require_provider), db: Session = Depends(get_db)):
    profile = db.scalar(select(ProviderProfile).where(ProviderProfile.user_id == user.id).order_by(ProviderProfile.id))
    return provider_summary(profile, user) if profile else None


@router.put("/me")
@router.post("/create")
def save_provider_profile(
    data: ProfileInput, user: User = Depends(require_provider), db: Session = Depends(get_db),
):
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    profile = db.scalar(select(ProviderProfile).where(ProviderProfile.user_id == user.id).order_by(ProviderProfile.id))
    if profile is None:
        profile = ProviderProfile(user_id=user.id, is_verified=False, jobs_completed=0)
        db.add(profile)
    for field, value in data.model_dump().items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)
    if len(profile.business_name) < 2:
        raise HTTPException(422, "Enter a business name")
    db.commit()
    return provider_summary(profile, user)


@router.get("/{user_id}")
def public_provider_profile(user_id: int, db: Session = Depends(get_db)):
    row = db.execute(provider_query().where(User.id == user_id).order_by(ProviderProfile.id)).first()
    if row is None:
        raise HTTPException(404, "Provider not found")
    return provider_summary(*row)
