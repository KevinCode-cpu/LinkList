from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import require_customer
from app.models.callback_request import CallbackRequest
from app.models.review import Review
from app.models.service import Service
from app.models.user import User

router = APIRouter(prefix="/reviews", tags=["Reviews"])


class ReviewInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=1500)


@router.post("/{service_id}", status_code=201)
def create_review(
    service_id: int, data: ReviewInput,
    customer: User = Depends(require_customer), db: Session = Depends(get_db),
):
    service = db.scalar(select(Service).where(Service.id == service_id).with_for_update())
    if service is None:
        raise HTTPException(404, "Service not found")
    has_callback = db.scalar(select(CallbackRequest.id).where(
        CallbackRequest.provider_id == service.provider_id, CallbackRequest.customer_id == customer.id,
        CallbackRequest.status == "accepted",
    ).limit(1))
    if not has_callback:
        raise HTTPException(403, "You can review a service after the provider accepts your callback")
    exists = db.scalar(select(Review.id).where(Review.customer_id == customer.id, Review.service_id == service.id).limit(1))
    if exists:
        raise HTTPException(409, "You have already reviewed this service")
    db.add(Review(service_id=service.id, customer_id=customer.id, **data.model_dump()))
    db.flush()
    count, average = db.execute(select(func.count(Review.id), func.avg(Review.rating)).where(
        Review.service_id == service.id, Review.is_demo.is_not(True),
    )).one()
    service.average_rating = round(float(average), 1)
    service.total_reviews = count
    db.commit()
    return {"message": "Review published"}


@router.get("/{service_id}")
def get_reviews(service_id: int, db: Session = Depends(get_db)):
    reviews = db.scalars(select(Review).where(
        Review.service_id == service_id, Review.is_demo.is_not(True),
    ).order_by(Review.id.desc()).limit(50))
    return [{"id": r.id, "rating": r.rating, "comment": r.comment, "created_at": r.created_at} for r in reviews]
