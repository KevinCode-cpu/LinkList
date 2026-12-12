from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import case, select, update
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import get_current_user
from app.models.callback_request import CallbackRequest
from app.models.service import Service
from app.models.user import User
from app.services.callback_contact import provider_contact_number
from app.services.notifications import record_notification
from app.services.provider_account import provider_profile_for

router = APIRouter(prefix="/callbacks", tags=["Callback Requests"])


@router.post("/create")
def create_callback_request(
    provider_id: int, requested_time: str,
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    if current_user.id == provider_id:
        raise HTTPException(422, "Choose another provider to request a callback")
    requested_time = requested_time.strip()
    if not requested_time or len(requested_time) > 100:
        raise HTTPException(422, "Enter a preferred callback time")
    published = select(Service.id).where(Service.provider_id == User.id).exists()
    provider = db.scalar(select(User).where(User.id == provider_id, (User.role == "provider") | published).with_for_update())
    if provider is None:
        raise HTTPException(404, "Provider not found")
    profile = provider_profile_for(db, provider.id)
    if not provider.is_available or (profile is not None and profile.is_available is False):
        raise HTTPException(409, "Provider is unavailable")
    pending = db.scalar(select(CallbackRequest.id).where(
        CallbackRequest.customer_id == current_user.id, CallbackRequest.provider_id == provider.id,
        CallbackRequest.status == "pending",
    ).limit(1))
    if pending is None:
        db.add(CallbackRequest(customer_id=current_user.id, provider_id=provider.id, requested_time=requested_time))
        record_notification(db, provider.id, "callback_received")
        db.commit()
    return {"message": "Callback request sent"}


@router.get("/provider")
def provider_requests(response: Response, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    rows = db.execute(select(CallbackRequest, User.full_name).outerjoin(
        User, User.id == CallbackRequest.customer_id,
    ).where(
        CallbackRequest.provider_id == current_user.id,
    ).order_by(CallbackRequest.id.desc()))
    return [
        {
            "id": request.id, "customer_id": request.customer_id, "provider_id": request.provider_id,
            "requested_time": request.requested_time, "status": request.status, "created_at": request.created_at,
            "customer_name": name or "Customer",
        }
        for request, name in rows
    ]


def decide(request_id: int, status: str, provider: User, db: Session):
    request = db.get(CallbackRequest, request_id)
    if request is None or request.provider_id != provider.id:
        raise HTTPException(404, "Request not found")
    if request.status == status:
        return {"message": f"Request {status}"}
    if request.status != "pending":
        raise HTTPException(409, "This request has already been answered")
    if status == "accepted" and not db.scalar(select(provider_contact_number()).where(User.id == provider.id)):
        raise HTTPException(409, "Add a phone number to your profile before accepting")
    result = db.execute(update(CallbackRequest).where(
        CallbackRequest.id == request_id, CallbackRequest.provider_id == provider.id, CallbackRequest.status == "pending",
    ).values(status=status))
    if result.rowcount != 1:
        db.refresh(request)
        if request.status != status:
            raise HTTPException(409, "This request has already been answered")
    else:
        record_notification(db, request.customer_id, "callback_accepted" if status == "accepted" else "callback_declined")
    db.commit()
    return {"message": f"Request {status}"}


@router.put("/accept/{request_id}")
def accept_request(request_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return decide(request_id, "accepted", current_user, db)


@router.put("/reject/{request_id}")
def reject_request(request_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return decide(request_id, "rejected", current_user, db)


@router.get("/my-requests")
def my_requests(response: Response, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    shared_phone = case((
        CallbackRequest.status == "accepted",
        provider_contact_number(),
    ))
    rows = db.execute(select(CallbackRequest, User.full_name, shared_phone).outerjoin(
        User, User.id == CallbackRequest.provider_id,
    ).where(CallbackRequest.customer_id == current_user.id).order_by(CallbackRequest.id.desc()))
    return [
        {
            "id": req.id, "requested_time": req.requested_time, "status": req.status,
            "provider_name": name or "Provider", "phone": phone,
        }
        for req, name, phone in rows
    ]


@router.get("/my")
def my_callbacks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(CallbackRequest).where(
        CallbackRequest.customer_id == current_user.id,
    ).order_by(CallbackRequest.created_at.desc())).all()
