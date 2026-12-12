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
from app.models.posting import Posting, PostingFile
from app.models.provider_verification import ProviderVerification
from app.models.user import User
from app.services.callback_contact import provider_contact_number
from app.services.notifications import record_notification
from app.services.postings import publish_offer
from app.services.provider_account import lock_account, provider_profile_for
from app.services.private_files import MAX_FILE_SIZE, PRIVATE_HEADERS as PRIVATE, download_attachment

router = APIRouter(tags=["Provider Verification"])
DocumentType = Literal["government_id", "sample"]


class Decision(BaseModel):
    status: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=300)
    revision: str = Field(min_length=32, max_length=32)
    offer_ids: list[int] = Field(default_factory=list)


def verification_status(record: ProviderVerification | None):
    if record is None:
        return {"status": "not_submitted"}
    return {"status": record.status, "document_type": record.document_type, "revision": record.revision,
            "submitted_at": record.submitted_at, "decided_at": record.decided_at, "reason": record.reason}


@router.get("/verification/me")
def my_verification(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers.update(PRIVATE)
    return verification_status(db.get(ProviderVerification, user.id))


def stage_verification(db: Session, provider: User, document_type: DocumentType, content: bytes,
                       content_type: str = "application/pdf"):
    record = db.get(ProviderVerification, provider.id)
    if record and (record.status == "approved" or (record.status == "pending" and record.document_type != "sample")):
        raise HTTPException(409, "Your verification is already submitted or approved")
    if record is None:
        record = ProviderVerification(provider_id=provider.id)
        db.add(record)
    record.pdf = content
    record.content_type = content_type
    record.revision = uuid4().hex
    record.document_type = document_type
    record.status = "pending"
    record.submitted_at = datetime.now(timezone.utc)
    record.decided_at = record.decided_by = record.reason = None
    return record


def save_submission(db: Session, user: User, document_type: DocumentType, pdf: bytes):
    record = stage_verification(db, lock_account(db, user.id), document_type, pdf)
    db.commit()
    return verification_status(record)


@router.post("/verification/submit", status_code=202)
async def submit_verification(
    request: Request, response: Response, document_type: DocumentType,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/pdf":
        raise HTTPException(415, "Choose a PDF document")
    pdf = bytearray()
    async for chunk in request.stream():
        if len(pdf) + len(chunk) > MAX_FILE_SIZE:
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
    ).where(ProviderVerification.status == status).order_by(ProviderVerification.submitted_at.desc()).limit(200)).all()
    supporting = {}
    offers = {}
    if status == "pending" and rows:
        revisions = [record.revision for record, _, _ in rows]
        for revision, posting_id, details in db.execute(select(Posting.verification_revision, Posting.id, Posting.details).where(
            Posting.verification_revision.in_(revisions), Posting.kind == "provider",
            Posting.service_id.is_(None), Posting.reviewed_at.is_(None),
        ).order_by(Posting.id)):
            offers.setdefault(revision, []).append({"id": posting_id, "details": details})
        documents = db.execute(select(Posting.verification_revision, Posting.id, PostingFile.kind).join(
            PostingFile, PostingFile.posting_id == Posting.id,
        ).where(Posting.verification_revision.in_(revisions), PostingFile.content.is_not(None)))
        for revision, posting_id, kind in documents:
            supporting.setdefault(revision, []).append({"posting_id": posting_id, "kind": kind})
    return [{**verification_status(record), "provider_id": record.provider_id, "name": name, "email": email,
             "supporting_files": supporting.get(record.revision, []), "offers": offers.get(record.revision, [])}
            for record, name, email in rows]


@router.get("/admin/verifications/{provider_id}/document")
def download_document(provider_id: int, revision: str, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    document = db.execute(select(ProviderVerification.pdf, ProviderVerification.content_type).where(
        ProviderVerification.provider_id == provider_id, ProviderVerification.status == "pending",
        ProviderVerification.revision == revision,
    )).one_or_none()
    if document is None or document.pdf is None:
        raise HTTPException(404, "No pending document found")
    return download_attachment(document.pdf, document.content_type or "application/pdf", f"verification-{provider_id}")


@router.get("/admin/verifications/{provider_id}/supporting/{posting_id}/{kind}")
def download_supporting_file(provider_id: int, posting_id: int, kind: Literal["photo", "certificate"], revision: str,
                             _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    record = db.get(ProviderVerification, provider_id)
    if record is None or record.status != "pending" or record.revision != revision:
        raise HTTPException(404, "No pending verification found")
    document = db.execute(select(PostingFile.content, PostingFile.content_type).join(Posting).where(
        Posting.id == posting_id, Posting.owner_id == provider_id, Posting.verification_revision == revision,
        PostingFile.kind == kind,
    )).one_or_none()
    if document is None or document.content is None:
        raise HTTPException(404, "Attachment not found")
    return download_attachment(document.content, document.content_type, f"verification-{posting_id}-{kind}")


@router.put("/admin/verifications/{provider_id}")
def review_document(
    provider_id: int, decision: Decision, response: Response,
    admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    if provider_id == admin.id:
        raise HTTPException(403, "An administrator cannot review their own document")
    provider = lock_account(db, provider_id)
    record = db.get(ProviderVerification, provider_id)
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
    record_notification(db, provider_id, "verification_approved" if record.status == "approved" else "verification_declined")
    if record.status == "approved" and decision.offer_ids and profile and (profile.business_name or "").strip() and db.scalar(
        select(provider_contact_number()).where(User.id == provider_id)
    ):
        offers = db.scalars(select(Posting).where(
            Posting.owner_id == provider_id, Posting.kind == "provider", Posting.verification_revision == record.revision,
            Posting.id.in_(decision.offer_ids), Posting.service_id.is_(None), Posting.reviewed_at.is_(None),
        ).order_by(Posting.id).with_for_update()).all()
        for offer in offers:
            publish_offer(db, offer, provider, admin.id)
    db.commit()
    response.headers.update(PRIVATE)
    return verification_status(record)
