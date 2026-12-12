from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.demo_provider import DemoProvider
from app.models.provider_profile import ProviderProfile
from app.models.saved_provider import SavedProvider
from app.models.user import User
from app.services.provider_account import provider_profile_for

router = APIRouter(prefix="/saved-providers", tags=["Saved Providers"])
ProviderKind = Literal["provider", "example"]


def saved_match(customer_id: int, provider_id: int, kind: ProviderKind):
    column = SavedProvider.example_provider_id if kind == "example" else SavedProvider.provider_id
    return select(SavedProvider).where(SavedProvider.customer_id == customer_id, column == provider_id)


@router.post("/save")
def save_provider(provider_id: int, kind: ProviderKind = "provider",
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Serialize saves from this account so retries cannot create duplicate bookmarks.
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    if db.scalar(saved_match(user.id, provider_id, kind)):
        return {"saved": True}

    item = SavedProvider(customer_id=user.id)
    if kind == "example":
        if db.get(DemoProvider, provider_id) is None:
            raise HTTPException(404, "Provider not found")
        item.example_provider_id = provider_id
    else:
        if provider_profile_for(db, provider_id) is None:
            raise HTTPException(404, "Provider not found")
        item.provider_id = provider_id
    db.add(item)
    db.commit()
    return {"saved": True}


@router.get("/")
def my_saved_providers(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    profile_id = select(ProviderProfile.id).where(
        ProviderProfile.user_id == SavedProvider.provider_id, ProviderProfile.is_demo.is_not(True),
    ).order_by(ProviderProfile.id.desc()).limit(1).correlate(SavedProvider).scalar_subquery()
    rows = db.execute(select(SavedProvider, ProviderProfile, DemoProvider).outerjoin(
        ProviderProfile, ProviderProfile.id == profile_id,
    ).outerjoin(
        DemoProvider, DemoProvider.id == SavedProvider.example_provider_id,
    ).where(SavedProvider.customer_id == user.id).order_by(SavedProvider.id.desc()))

    return [{"saved_id": saved.id, "provider_id": example.id if example else profile.user_id,
             "kind": "example" if example else "provider",
             "business_name": example.display_name if example else profile.business_name,
             "experience": example.experience if example else profile.experience_years,
             "whatsapp": None}
            for saved, profile, example in rows if profile or example]


@router.get("/check/{provider_id}")
def check_saved_provider(provider_id: int, response: Response, kind: ProviderKind = "provider",
                         user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return {"saved": db.scalar(saved_match(user.id, provider_id, kind)) is not None}


@router.delete("/{provider_id}")
def remove_saved_provider(provider_id: int, kind: ProviderKind = "provider",
                          user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for item in db.scalars(saved_match(user.id, provider_id, kind)):
        db.delete(item)
    db.commit()
    return {"saved": False}
