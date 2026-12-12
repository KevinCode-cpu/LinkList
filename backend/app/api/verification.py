from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import get_db
from app.core.security import get_current_user, require_admin
from app.models.provider_verification import ProviderVerification
from app.models.user import User
from app.services.provider_account import lock_provider, provider_profile_for, require_provider

router = APIRouter(tags=["Provider Verification"])
MAX_PDF_BYTES = 5 * 1024 * 1024
PRIVATE = {"Cache-Control": "private, no-store"}
DocumentType = Literal["government_id", "sample"]


class Decision(BaseModel):
    status: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=300)
    revision: str = Field(min_length=32, max_length=32)


def verification_status(record: ProviderVerification | None):
    if record is None:
        return {"status": "not_submitted"}
    return {"status": record.status, "document_type": record.document_type, "revision": record.revision,
            "submitted_at": record.submitted_at, "decided_at": record.decided_at, "reason": record.reason}


@router.get("/verification/me")
def my_verification(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers.update(PRIVATE)
    return verification_status(db.get(ProviderVerification, require_provider(user).id))


def save_submission(db: Session, user: User, document_type: DocumentType, pdf: bytes):
    provider = lock_provider(db, user)
    record = db.get(ProviderVerification, provider.id)
    if record and (record.status == "approved" or (record.status == "pending" and record.document_type != "sample")):
        raise HTTPException(409, "Your verification is already submitted or approved")
    if record is None:
        record = ProviderVerification(provider_id=provider.id)
        db.add(record)
    record.pdf = pdf
    record.revision = uuid4().hex
    record.document_type = document_type
    record.status = "pending"
    record.submitted_at = datetime.now(timezone.utc)
    record.decided_at = record.decided_by = record.reason = None
    db.commit()
    return verification_status(record)


@router.post("/verification/submit", status_code=202)
async def submit_verification(
    request: Request, response: Response, document_type: DocumentType,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    require_provider(user)
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/pdf":
        raise HTTPException(415, "Choose a PDF document")
    pdf = bytearray()
    async for chunk in request.stream():
        if len(pdf) + len(chunk) > MAX_PDF_BYTES:
            raise HTTPException(413, "The PDF must be 5 MB or smaller")
        pdf.extend(chunk)
    if not pdf.startswith(b"%PDF-") or not pdf[-1024:].rstrip().endswith(b"%%EOF"):
        raise HTTPException(422, "Choose a valid PDF document")
    response.headers.update(PRIVATE)
    return await run_in_threadpool(save_submission, db, user, document_type, bytes(pdf))


@router.get("/admin/verifications")
def review_queue(
    response: Response, status: Literal["pending", "approved", "rejected"] = "pending",
    _admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    response.headers.update(PRIVATE)
    rows = db.execute(select(ProviderVerification, User.full_name, User.email).join(
        User, User.id == ProviderVerification.provider_id,
    ).where(ProviderVerification.status == status).order_by(ProviderVerification.submitted_at.desc()).limit(200))
    return [{**verification_status(record), "provider_id": record.provider_id, "name": name, "email": email}
            for record, name, email in rows]


@router.get("/admin/verifications/{provider_id}/document")
def download_document(provider_id: int, revision: str, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    pdf = db.scalar(select(ProviderVerification.pdf).where(
        ProviderVerification.provider_id == provider_id, ProviderVerification.status == "pending",
        ProviderVerification.revision == revision,
    ))
    if pdf is None:
        raise HTTPException(404, "No pending document found")
    return Response(pdf, media_type="application/pdf", headers={**PRIVATE,
        "Content-Disposition": f'attachment; filename="verification-{provider_id}.pdf"',
        "X-Content-Type-Options": "nosniff",
    })


@router.put("/admin/verifications/{provider_id}")
def review_document(
    provider_id: int, decision: Decision, response: Response,
    admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    if provider_id == admin.id:
        raise HTTPException(403, "An administrator cannot review their own document")
    provider = db.scalar(select(User).where(User.id == provider_id, User.role == "provider").with_for_update())
    record = db.get(ProviderVerification, provider_id) if provider else None
    if record is None:
        raise HTTPException(404, "Provider verification not found")
    if record.status != "pending" or record.revision != decision.revision:
        raise HTTPException(409, "This submission changed. Refresh the review queue")
    if decision.status == "approved" and record.document_type == "sample":
        raise HTTPException(422, "A sample PDF cannot verify a provider")
    record.status = decision.status
    record.reason = decision.reason.strip() or None
    record.decided_by = admin.id
    record.decided_at = datetime.now(timezone.utc)
    record.pdf = None
    profile = provider_profile_for(db, provider_id)
    if profile is not None:
        profile.is_verified = decision.status == "approved"
    db.commit()
    response.headers.update(PRIVATE)
    return verification_status(record)
