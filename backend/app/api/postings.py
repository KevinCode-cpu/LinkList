from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, ValidationError
from python_multipart.exceptions import MultipartParseError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from app.api.verification import stage_verification
from app.core.config import get_db
from app.core.security import get_current_user, require_admin
from app.models.provider_profile import ProviderProfile
from app.models.posting import Posting, PostingFile
from app.models.provider_verification import ProviderVerification
from app.models.user import User
from app.schemas.posting import PostingForm
from app.schemas.provider_profile import ProviderProfileUpdate
from app.services.notifications import record_notification
from app.services.postings import listing_from_form, posting_summary, publish_offer
from app.services.private_files import MAX_FILE_SIZE, PRIVATE_HEADERS, document_type, download_attachment
from app.services.provider_account import lock_account, provider_profile_for

router = APIRouter(tags=["Service Submissions"])
FileKind = Literal["identity", "photo", "certificate"]
FILES = ("identity", "photo", "certificate")


class ReviewDecision(BaseModel):
    decision: Literal["approve", "decline"]
    note: str = Field(default="", max_length=300)


def attachment_info(db: Session, ids: list[int]) -> dict:
    rows = db.execute(select(PostingFile.posting_id, PostingFile.kind, PostingFile.content.is_not(None)).where(
        PostingFile.posting_id.in_(ids),
    ).order_by(PostingFile.kind))
    result = {}
    for posting_id, kind, available in rows:
        result.setdefault(posting_id, []).append({"kind": kind, "available": available})
    return result


class PostingTooLarge(MultiPartException):
    pass


async def read_submission(request: Request):
    async def bounded_stream():
        size = 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > 3 * MAX_FILE_SIZE + 65536:
                raise PostingTooLarge("The upload exceeds the size limit")
            yield chunk

    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise HTTPException(415, "Submit the form as multipart data")
    try:
        form = await MultiPartParser(request.headers, bounded_stream(), max_files=3, max_fields=1,
                                     max_part_size=16384).parse()
    except PostingTooLarge as exc:
        raise HTTPException(413, "Each attachment must be 5 MB or smaller") from exc
    except (MultiPartException, MultipartParseError) as exc:
        raise HTTPException(422, "Unable to read the submitted attachments") from exc

    try:
        try:
            details = PostingForm.model_validate_json(form.get("details", ""))
        except ValidationError as exc:
            field = exc.errors()[0]["loc"]
            name = str(field[0]).replace("_", " ") if field else "form"
            raise HTTPException(422, f"Check the {name} field") from exc
        attachments = {}
        for kind, file in form.multi_items():
            if kind == "details":
                continue
            if kind not in FILES or kind in attachments or not isinstance(file, UploadFile):
                raise HTTPException(422, "Upload at most one attachment per field")
            content = await file.read(MAX_FILE_SIZE + 1)
            mime = document_type(content)
            if kind == "photo" and mime == "application/pdf":
                raise HTTPException(422, "Choose a JPEG or PNG for your profile picture")
            attachments[kind] = (mime, content)
        return details, attachments
    finally:
        await form.close()


def save_posting(db: Session, user: User, form: PostingForm, attachments: dict, key: str | None):
    if not (form.locality and form.sub_district and form.district and form.state and form.pin_code.isascii()
            and form.pin_code.isdecimal() and len(form.pin_code) == 6):
        raise HTTPException(422, "Complete the location fields and enter a six-digit PIN code")
    if not form.availability or not form.languages:
        raise HTTPException(422, "Choose at least one working day and one language")
    if form.payment_type == "hourly" and form.minimum_booking is None:
        raise HTTPException(422, "Choose a minimum booking for hourly pricing")
    if attachments and not form.background_consent:
        raise HTTPException(422, "Confirm consent before submitting verification attachments")
    if "identity" in attachments and form.identity_type is None:
        raise HTTPException(422, "Select the type of identity document")
    locked = lock_account(db, user.id)
    if key:
        existing = db.scalar(select(Posting).where(Posting.owner_id == user.id, Posting.request_key == key))
        if existing:
            return posting_summary(existing, db.get(ProviderVerification, user.id))

    listing_from_form(form)
    verification = db.get(ProviderVerification, user.id)
    approved = verification and verification.status == "approved"
    profile = provider_profile_for(db, user.id)
    phone = form.callback_phone or locked.phone or (profile.whatsapp if profile else None)
    try:
        contact = ProviderProfileUpdate(
            business_name=(profile.business_name if profile else None) or form.business_name or locked.full_name,
            about=(profile.about if profile else None) or form.description[:1200],
            phone=phone or "", experience_years=form.experience_years or 0, languages=", ".join(form.languages),
        )
    except ValidationError as exc:
        raise HTTPException(422, "Enter a service name and a valid callback number with 10 to 15 digits") from exc
    if profile is None:
        profile = ProviderProfile(user_id=user.id, is_verified=bool(approved), **contact.model_dump(exclude={"phone"}))
        db.add(profile)
    if form.callback_phone or not locked.phone:
        locked.phone = contact.phone

    pending_real = verification and verification.status == "pending" and verification.document_type != "sample"
    if (pending_real or approved) and "identity" in attachments:
        raise HTTPException(409, "Your ID is already submitted or approved. Submit this listing without a new ID.")
    if "identity" in attachments:
        mime, content = attachments.pop("identity")
        if form.identity_type == "sample" and mime != "application/pdf":
            raise HTTPException(422, "Choose a PDF for a sample submission")
        stage_type = "sample" if form.identity_type == "sample" else "government_id"
        verification = stage_verification(db, locked, stage_type, content, mime)
    elif verification is None or verification.status == "rejected":
        raise HTTPException(422, "Upload a government ID or sample PDF to submit your listing")
    posting = Posting(owner_id=user.id, kind="provider", details=form.model_dump(exclude={"callback_phone"}),
                      verification_revision=verification.revision)
    db.add(posting)
    posting.request_key = key
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "That callback phone number is already in use") from exc
    for kind, (mime, content) in attachments.items():
        db.add(PostingFile(posting_id=posting.id, kind=kind, content_type=mime, content=content))
    result = posting_summary(posting, verification)
    db.commit()
    return result


@router.post("/jobs/submissions", status_code=201)
async def submit_posting(request: Request, response: Response, user: User = Depends(get_current_user),
                         db: Session = Depends(get_db)):
    key = request.headers.get("Idempotency-Key")
    try:
        key = str(UUID(key)) if key else None
    except ValueError as exc:
        raise HTTPException(422, "Invalid submission reference") from exc
    form, attachments = await read_submission(request)
    response.headers.update(PRIVATE_HEADERS)
    return await run_in_threadpool(save_posting, db, user, form, attachments, key)


@router.get("/jobs/submissions")
def my_postings(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Posting).where(Posting.owner_id == user.id).order_by(Posting.id.desc())).all()
    verification = db.get(ProviderVerification, user.id)
    documents = attachment_info(db, [posting.id for posting in rows])
    response.headers.update(PRIVATE_HEADERS)
    return [{**posting_summary(posting, verification), "documents": documents.get(posting.id, [])}
            for posting in rows]


@router.get("/jobs/submissions/eligibility")
def service_post_eligibility(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    response.headers.update(PRIVATE_HEADERS)
    submitted = select(Posting.id).where(Posting.owner_id == user.id, Posting.kind == "provider").exists()
    return {"has_service_posts": bool(db.scalar(select(submitted)))}


@router.get("/jobs/submissions/{posting_id}")
def my_posting(posting_id: int, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    posting = db.scalar(select(Posting).where(Posting.id == posting_id, Posting.owner_id == user.id))
    if posting is None:
        raise HTTPException(404, "Submission not found")
    response.headers.update(PRIVATE_HEADERS)
    return {**posting_summary(posting, db.get(ProviderVerification, user.id)),
            "documents": attachment_info(db, [posting.id]).get(posting.id, [])}


@router.get("/admin/service-postings")
def service_reviews(response: Response, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(select(Posting, User.full_name, ProviderVerification).join(
        User, User.id == Posting.owner_id,
    ).outerjoin(ProviderVerification, ProviderVerification.provider_id == Posting.owner_id)
        .where(Posting.kind == "provider").order_by(Posting.id.desc())).all()
    documents = attachment_info(db, [posting.id for posting, _, _ in rows])
    response.headers.update(PRIVATE_HEADERS)
    return [{**posting_summary(posting, verification), "name": name, "documents": documents.get(posting.id, []),
             "identity_review": ({"provider_id": verification.provider_id, "revision": verification.revision,
                                  "document_type": verification.document_type,
                                  "matches_listing": posting.verification_revision == verification.revision}
                                 if verification and verification.status == "pending" else None)}
            for posting, name, verification in rows]


@router.put("/admin/service-postings/{posting_id}")
def review_service(posting_id: int, decision: ReviewDecision, response: Response,
                   admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    owner_id = db.scalar(select(Posting.owner_id).where(Posting.id == posting_id, Posting.kind == "provider"))
    if owner_id is None:
        raise HTTPException(404, "Service submission not found")
    if owner_id == admin.id:
        raise HTTPException(403, "An administrator cannot review their own listing")
    owner = lock_account(db, owner_id)
    posting = db.scalar(select(Posting).where(Posting.id == posting_id).with_for_update())
    verification = db.get(ProviderVerification, owner_id)
    if posting.service_id and decision.decision == "approve":
        return posting_summary(posting, verification)
    if posting.service_id or posting.reviewed_at:
        raise HTTPException(409, "This service was already reviewed")
    if decision.decision == "approve":
        publish_offer(db, posting, owner, admin.id, decision.note)
    else:
        posting.reviewed_by = admin.id
        posting.reviewed_at = datetime.now(timezone.utc)
        posting.review_note = decision.note.strip() or None
        record_notification(db, owner_id, "service_declined", posting.id, posting.details.get("title"))
    db.commit()
    response.headers.update(PRIVATE_HEADERS)
    return posting_summary(posting, verification)


@router.get("/admin/service-postings/{posting_id}/files/{kind}")
def service_review_file(posting_id: int, kind: FileKind, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return get_posting_file(db, posting_id, kind, Posting.kind == "provider")


@router.get("/jobs/submissions/{posting_id}/files/{kind}")
def my_submission_file(posting_id: int, kind: FileKind, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_posting_file(db, posting_id, kind, Posting.owner_id == user.id)


def get_posting_file(db: Session, posting_id: int, kind: FileKind, access):
    document = db.execute(select(PostingFile.content, PostingFile.content_type).join(
        Posting, Posting.id == PostingFile.posting_id,
    ).where(PostingFile.posting_id == posting_id, PostingFile.kind == kind, access)).one_or_none()
    if document is None or document.content is None:
        raise HTTPException(404, "Attachment not found")
    return download_attachment(document.content, document.content_type, f"submission-{posting_id}-{kind}")
