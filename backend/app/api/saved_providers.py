from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.providers import provider_query, provider_summary
from app.core.config import get_db
from app.core.dependencies import require_customer
from app.models.saved_provider import SavedProvider
from app.models.user import User

router = APIRouter(prefix="/saved-providers", tags=["Saved providers"])


def bookmark(customer_id, provider_id):
    return (SavedProvider.customer_id == customer_id, SavedProvider.provider_id == provider_id)


@router.post("/save")
def save_provider(provider_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    if db.execute(provider_query().where(User.id == provider_id)).first() is None:
        raise HTTPException(404, "Provider not found")
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    if not db.scalar(select(SavedProvider.id).where(*bookmark(user.id, provider_id)).limit(1)):
        db.add(SavedProvider(customer_id=user.id, provider_id=provider_id))
        db.commit()
    return {"saved": True}


@router.get("/")
def my_saved_providers(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    rows = db.execute(provider_query().join(SavedProvider, SavedProvider.provider_id == User.id).where(
        SavedProvider.customer_id == user.id,
    ).order_by(SavedProvider.id.desc()))
    return [provider_summary(profile, provider) for profile, provider in rows]


@router.get("/check/{provider_id}")
def check_saved_provider(provider_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return {"saved": bool(db.scalar(select(SavedProvider.id).where(*bookmark(user.id, provider_id)).limit(1)))}


@router.delete("/{provider_id}", status_code=204)
def remove_saved_provider(provider_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    db.execute(delete(SavedProvider).where(*bookmark(user.id, provider_id)))
    db.commit()
