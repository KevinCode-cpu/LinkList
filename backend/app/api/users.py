from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user, require_provider
from app.models.user import User

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me")
def get_my_profile(user: User = Depends(get_current_user)):
    return {"id": user.id, "full_name": user.full_name, "phone": user.phone, "role": user.role,
            "is_verified": user.is_verified, "is_available": user.is_available}


@router.put("/availability")
def update_availability(
    is_available: bool, user: User = Depends(require_provider), db: Session = Depends(get_db),
):
    if is_available and not user.phone:
        raise HTTPException(409, "Add a phone number in your account before accepting callbacks")
    user.is_available = is_available
    db.commit()
    return {"is_available": user.is_available}


@router.get("/availability")
def get_availability(user: User = Depends(require_provider)):
    return {"is_available": bool(user.is_available and user.phone)}
