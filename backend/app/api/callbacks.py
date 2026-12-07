from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import require_customer, require_provider
from app.models.callback_request import CallbackRequest
from app.models.provider_profile import ProviderProfile
from app.models.user import User

router = APIRouter(prefix="/callbacks", tags=["Callback requests"])


def request_info(req, name):
    return {
        "id": req.id, "provider_id": req.provider_id, "requested_time": req.requested_time,
        "status": req.status, "created_at": req.created_at, **name,
    }


@router.post("/create", status_code=201)
def create_callback(
    provider_id: int, requested_time: str,
    customer: User = Depends(require_customer), db: Session = Depends(get_db),
):
    if requested_time != "Now":
        try:
            when = datetime.fromisoformat(requested_time)
            if when.tzinfo is None or when <= datetime.now(timezone.utc):
                raise ValueError
        except ValueError:
            raise HTTPException(422, "Choose a future callback time or request a callback now")
        requested_time = when.astimezone(timezone.utc).isoformat()
    provider = db.scalar(
        select(User).join(ProviderProfile, ProviderProfile.user_id == User.id)
        .where(User.id == provider_id, User.role == "provider", ProviderProfile.is_demo.is_not(True))
        .with_for_update(of=User)
    )
    if provider is None:
        raise HTTPException(404, "Provider not found")
    if not provider.is_available or not provider.phone:
        raise HTTPException(409, "This provider is unavailable for callbacks")
    existing = db.scalar(select(CallbackRequest).where(
        CallbackRequest.customer_id == customer.id, CallbackRequest.provider_id == provider_id,
        CallbackRequest.status == "pending",
    ))
    if existing:
        return {"id": existing.id, "status": existing.status, "message": "You already have a pending request"}
    req = CallbackRequest(customer_id=customer.id, provider_id=provider_id, requested_time=requested_time)
    db.add(req)
    db.commit()
    return {"id": req.id, "status": req.status, "message": "Callback requested"}


@router.get("/provider")
def provider_requests(provider: User = Depends(require_provider), db: Session = Depends(get_db)):
    rows = db.execute(
        select(CallbackRequest, User.full_name).join(User, User.id == CallbackRequest.customer_id)
        .where(CallbackRequest.provider_id == provider.id).order_by(CallbackRequest.id.desc())
    )
    return [request_info(req, {"customer_name": name}) for req, name in rows]


def record_decision(request_id, status, provider, db):
    conditions = (CallbackRequest.id == request_id, CallbackRequest.provider_id == provider.id)
    current = db.scalar(select(CallbackRequest.status).where(*conditions))
    if current is None:
        raise HTTPException(404, "Callback request not found")
    if current == status:
        return {"status": status}
    if status == "accepted" and not provider.phone:
        raise HTTPException(409, "Add a phone number to your account before accepting")
    result = db.execute(
        update(CallbackRequest).where(*conditions, CallbackRequest.status == "pending").values(status=status)
    )
    if not result.rowcount:
        raise HTTPException(409, "This request has already been answered")
    db.commit()
    return {"status": status}


@router.put("/accept/{request_id}")
def accept(request_id: int, provider: User = Depends(require_provider), db: Session = Depends(get_db)):
    return record_decision(request_id, "accepted", provider, db)


@router.put("/reject/{request_id}")
def reject(request_id: int, provider: User = Depends(require_provider), db: Session = Depends(get_db)):
    return record_decision(request_id, "rejected", provider, db)


@router.get("/my")
@router.get("/my-requests")
def customer_requests(customer: User = Depends(require_customer), db: Session = Depends(get_db)):
    rows = db.execute(
        select(CallbackRequest, User.full_name, User.phone).join(User, User.id == CallbackRequest.provider_id)
        .where(CallbackRequest.customer_id == customer.id).order_by(CallbackRequest.id.desc())
    )
    return [
        request_info(req, {"provider_name": name, "phone": phone if req.status == "accepted" else None})
        for req, name, phone in rows
    ]
