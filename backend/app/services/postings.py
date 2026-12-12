from datetime import datetime, timezone

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.services import stage_service
from app.models.posting import Posting
from app.models.provider_verification import ProviderVerification
from app.models.user import User
from app.schemas.posting import PostingForm
from app.schemas.service import ServiceCreate
from app.services.catalog import canonical_service_key
from app.services.notifications import record_notification


def posting_summary(posting: Posting, verification: ProviderVerification | None = None):
    note = posting.review_note
    if posting.kind == "customer":
        status = "archived"
    elif posting.service_id:
        status = "published"
    elif posting.reviewed_at:
        status = "review_declined"
    elif verification and verification.status == "approved":
        status = "pending_review"
    elif verification and verification.status == "rejected":
        status, note = "verification_declined", verification.reason
    else:
        status = "pending_verification"
    return {"id": posting.id, "kind": posting.kind, "job_id": posting.job_id, "service_id": posting.service_id,
            "status": status, "note": note, "submitted_at": posting.submitted_at, "details": posting.details}


def listing_from_form(form: PostingForm) -> ServiceCreate:
    if canonical_service_key(form.category) is None:
        raise HTTPException(422, "Choose a service from the LinkList catalog")
    key = "hourly_rate" if form.payment_type == "hourly" else "fixed_price"
    try:
        return ServiceCreate(title=form.title, description=form.description, category=form.category,
                             experience_years=form.experience_years or 0, locality=form.locality,
                             district=form.district, state=form.state, pin_code=form.pin_code,
                             payment_type=form.payment_type, **{key: form.budget})
    except ValidationError as exc:
        fields = exc.errors()[0]["loc"]
        field = str(fields[0]).replace("_", " ") if fields else "service"
        raise HTTPException(422, f"Check the {field} field for this service listing") from exc


def publish_offer(db: Session, posting: Posting, owner: User, reviewer_id: int, note: str = ""):
    data = listing_from_form(PostingForm.model_validate(posting.details))
    posting.service_id = stage_service(db, owner, data, reuse_identical=False)
    posting.reviewed_by = reviewer_id
    posting.reviewed_at = datetime.now(timezone.utc)
    posting.review_note = note.strip() or None
    record_notification(db, owner.id, "service_published", posting.id, data.title)


def public_posting_details(details: dict | None) -> dict:
    fields = ("availability", "languages", "minimum_booking", "experience_years", "sub_district",
              "service_radius_km", "workday_start", "workday_end", "response_time_minutes", "emergency_service")
    return {key: details[key] for key in fields if details and details.get(key) is not None}


def public_service_posting_details(db: Session, service_id: int) -> dict:
    details = db.scalar(select(Posting.details).where(Posting.service_id == service_id))
    return public_posting_details(details)
