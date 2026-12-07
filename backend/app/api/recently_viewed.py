from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.providers import provider_query, provider_summary
from app.core.config import get_db
from app.core.dependencies import require_customer
from app.models.recently_viewed import RecentlyViewed
from app.models.user import User

router = APIRouter(prefix="/recently-viewed", tags=["Recently viewed"])


@router.post("/add", status_code=204)
def add_recently_viewed(provider_id: int, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    if db.execute(provider_query().where(User.id == provider_id)).first() is None:
        raise HTTPException(404, "Provider not found")
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    db.execute(delete(RecentlyViewed).where(
        RecentlyViewed.customer_id == user.id, RecentlyViewed.provider_id == provider_id,
    ))
    db.add(RecentlyViewed(customer_id=user.id, provider_id=provider_id))
    db.flush()
    recent = select(RecentlyViewed.id).where(RecentlyViewed.customer_id == user.id).order_by(
        RecentlyViewed.id.desc(),
    ).limit(20)
    db.execute(delete(RecentlyViewed).where(RecentlyViewed.customer_id == user.id, RecentlyViewed.id.not_in(recent)))
    db.commit()


@router.get("/")
def get_recently_viewed(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    rows = db.execute(provider_query().join(RecentlyViewed, RecentlyViewed.provider_id == User.id).where(
        RecentlyViewed.customer_id == user.id,
    ).order_by(RecentlyViewed.id.desc()).limit(20))
    return [provider_summary(profile, provider) for profile, provider in rows]
