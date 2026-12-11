from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.provider_profile import ProviderProfile
from app.models.user import User


def require_provider(user: User) -> User:
    if user.role != "provider":
        raise HTTPException(403, "A provider account is required")
    return user


def lock_provider(db: Session, user: User) -> User:
    return db.scalars(select(User).where(User.id == require_provider(user).id).with_for_update()
                      .execution_options(populate_existing=True)).one()


def provider_profile_for(db: Session, user_id: int) -> ProviderProfile | None:
    return db.scalar(select(ProviderProfile).where(
        ProviderProfile.user_id == user_id, ProviderProfile.is_demo.is_not(True),
    ).order_by(ProviderProfile.id.desc()).limit(1))
