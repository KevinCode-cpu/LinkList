from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.provider_profile import ProviderProfile
from app.models.user import User


def lock_account(db: Session, user_id: int) -> User:
    locked = db.scalar(select(User).where(User.id == user_id).with_for_update().execution_options(populate_existing=True))
    if locked is None:
        raise HTTPException(404, "The account is no longer available")
    return locked


def provider_profile_for(db: Session, user_id: int) -> ProviderProfile | None:
    return db.scalar(select(ProviderProfile).where(
        ProviderProfile.user_id == user_id, ProviderProfile.is_demo.is_not(True),
    ).order_by(ProviderProfile.id.desc()).limit(1))
