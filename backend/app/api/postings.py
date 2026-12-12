from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, ValidationError
from python_multipart.exceptions import MultipartParseError
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from app.api.services import stage_service
from app.api.verification import stage_verification
from app.core.config import get_db
from app.core.security import get_current_user, require_admin
from app.models.job import Job
from app.models.posting import Posting, PostingFile
from app.models.provider_verification import ProviderVerification
from app.models.user import User
from app.schemas.posting import PostingForm
from app.schemas.service import ServiceCreate
from app.services.catalog import canonical_service_key
from app.services.postings import create_customer_posting
from app.services.private_files import MAX_FILE_SIZE, PRIVATE_HEADERS, document_type, download_attachment
from app.services.provider_account import lock_provider

router = APIRouter(tags=["Job Submissions"])
FileKind = Literal["identity", "photo", "certificate"]
FILES = ("identity", "photo", "certificate")


class ReviewDecision(BaseModel):
    decision: Literal["approve", "decline"]
    note: str = Field(default="", max_length=300)


def posting_summary(posting: Posting, *, job: Job | None = None, verification: ProviderVerification | None = None):
    if job is not None:
        status, note = job.status, posting.review_note
    elif posting.service_id:
        status, note = "published", None
    else:
        status = {"approved": "ready_to_publish", "rejected": "verification_declined"}.get(
            verification.status if verification else None, "pending_verification",
        )
        note = verification.reason if verification else None
    return {"id": posting.id, "kind": posting.kind, "job_id": posting.job_id, "service_id": posting.service_id,
            "status": status, "note": note, "submitted_at": posting.submitted_at, "details": posting.details}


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
    if user.role not in {"provider", "customer"}:
        raise HTTPException(403, "A customer or provider account is required")
    locked = db.scalar(select(User).where(User.id == user.id).with_for_update())
    if locked is None:
        raise HTTPException(401, "The account is no longer available")
    if key:
        existing = db.scalar(select(Posting).where(Posting.owner_id == user.id, Posting.request_key == key))
        if existing:
            return posting_summary(existing, job=db.get(Job, existing.job_id) if existing.job_id else None,
                                   verification=db.get(ProviderVerification, user.id) if existing.kind == "provider" else None)
    verification = None
    job = None
    if user.role == "customer":
        posting = create_customer_posting(db, user, form)
        job = db.get(Job, posting.job_id)
    else:
        provider = locked
        listing_from_form(form)
        verification = db.get(ProviderVerification, provider.id)
        pending_real = verification and verification.status == "pending" and verification.document_type != "sample"
        approved = verification and verification.status == "approved"
        if (pending_real or approved) and "identity" in attachments:
            raise HTTPException(409, "Your ID is already submitted or approved. Submit this listing without a new ID.")
        if "identity" in attachments:
            mime, content = attachments.pop("identity")
            if form.identity_type == "sample" and mime != "application/pdf":
                raise HTTPException(422, "Choose a PDF for a sample submission")
            stage_type = "sample" if form.identity_type == "sample" else "government_id"
            verification = stage_verification(db, provider, stage_type, content, mime)
        elif verification is None or verification.status == "rejected":
            raise HTTPException(422, "Upload a government ID or sample PDF to submit your first listing")
        posting = Posting(owner_id=provider.id, kind="provider", details=form.model_dump(),
                          verification_revision=verification.revision)
        db.add(posting)
    posting.request_key = key
    db.flush()
    for kind, (mime, content) in attachments.items():
        db.add(PostingFile(posting_id=posting.id, kind=kind, content_type=mime, content=content))
    result = posting_summary(posting, job=job, verification=verification)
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
    rows = db.execute(select(Posting, Job).outerjoin(Job, Job.id == Posting.job_id).where(
        Posting.owner_id == user.id,
    ).order_by(Posting.id.desc())).all()
    verification = db.get(ProviderVerification, user.id) if user.role == "provider" else None
    documents = attachment_info(db, [posting.id for posting, _ in rows])
    response.headers.update(PRIVATE_HEADERS)
    return [{**posting_summary(posting, job=job, verification=verification), "documents": documents.get(posting.id, [])}
            for posting, job in rows]


@router.get("/jobs/submissions/{posting_id}")
def my_posting(posting_id: int, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    posting = db.scalar(select(Posting).where(Posting.id == posting_id, Posting.owner_id == user.id))
    if posting is None:
        raise HTTPException(404, "Submission not found")
    job = db.get(Job, posting.job_id) if posting.job_id is not None else None
    verification = db.get(ProviderVerification, user.id) if posting.kind == "provider" else None
    response.headers.update(PRIVATE_HEADERS)
    return {**posting_summary(posting, job=job, verification=verification),
            "documents": attachment_info(db, [posting.id]).get(posting.id, [])}


@router.post("/jobs/submissions/{posting_id}/publish")
def publish_draft(posting_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = lock_provider(db, user)
    posting = db.scalar(select(Posting).where(Posting.id == posting_id, Posting.owner_id == provider.id,
                                             Posting.kind == "provider").with_for_update())
    if posting is None:
        raise HTTPException(404, "Service draft not found")
    if posting.service_id:
        return {"service_id": posting.service_id}
    data = listing_from_form(PostingForm.model_validate(posting.details))
    posting.service_id = stage_service(db, provider, data, reuse_identical=False)
    service_id = posting.service_id
    db.commit()
    return {"service_id": service_id}


@router.get("/admin/job-postings")
def job_review_queue(response: Response, status: Literal["all", "pending_review", "review_declined", "open"] = "all",
                     _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    query = select(Job, Posting, User.full_name).outerjoin(Posting, Posting.job_id == Job.id).join(
        User, User.id == Job.customer_id,
    ).where(Job.service_id.is_(None))
    if status != "all":
        query = query.where(Job.status == status)
    rows = db.execute(query.order_by(Job.id.desc()).limit(150)).all()
    files = attachment_info(db, [posting.id for _, posting, _ in rows if posting is not None])
    response.headers.update(PRIVATE_HEADERS)
    return [{"job_id": job.id, "name": name, "status": job.status, "posting_id": posting.id if posting else None,
             "details": posting.details if posting else {"title": job.title, "category": job.category, "description": job.description},
             "documents": files.get(posting.id, []) if posting else [], "note": posting.review_note if posting else None}
            for job, posting, name in rows]


@router.get("/admin/job-postings/{posting_id}/files/{kind}")
def job_review_file(posting_id: int, kind: FileKind, _admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return get_posting_file(db, posting_id, kind, admin=True)


@router.get("/jobs/submissions/{posting_id}/files/{kind}")
def my_submission_file(posting_id: int, kind: FileKind, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_posting_file(db, posting_id, kind, owner_id=user.id)


def get_posting_file(db: Session, posting_id: int, kind: FileKind, *, owner_id: int | None = None, admin: bool = False):
    access = Posting.kind == "customer" if admin else Posting.owner_id == owner_id
    document = db.execute(select(PostingFile.content, PostingFile.content_type).join(
        Posting, Posting.id == PostingFile.posting_id,
    ).where(PostingFile.posting_id == posting_id, PostingFile.kind == kind, access)).one_or_none()
    if document is None or document.content is None:
        raise HTTPException(404, "Attachment not found")
    return download_attachment(document.content, document.content_type, f"submission-{posting_id}-{kind}")


@router.put("/admin/job-postings/{posting_id}")
def review_job_posting(posting_id: int, decision: ReviewDecision, response: Response,
                       admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    posting = db.scalar(select(Posting).where(Posting.id == posting_id, Posting.kind == "customer").with_for_update())
    job = db.scalar(select(Job).where(Job.id == posting.job_id).with_for_update()) if posting else None
    if job is None:
        raise HTTPException(404, "Job submission not found")
    if job.status != "pending_review":
        raise HTTPException(409, "This job is no longer pending review")
    job.status = "open" if decision.decision == "approve" else "review_declined"
    posting.reviewed_by = admin.id
    posting.reviewed_at = datetime.now(timezone.utc)
    posting.review_note = decision.note.strip() or None
    db.execute(update(PostingFile).where(PostingFile.posting_id == posting.id, PostingFile.kind == "identity")
               .values(content=None))
    saved = posting_summary(posting, job=job)
    db.commit()
    response.headers.update(PRIVATE_HEADERS)
    return saved
