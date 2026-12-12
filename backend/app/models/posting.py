from datetime import datetime, timezone

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import deferred

from app.core.database import Base


class Posting(Base):
    __tablename__ = "posting_submissions"
    __table_args__ = (UniqueConstraint("owner_id", "request_key"),)

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    kind = Column(String(16), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), unique=True)
    service_id = Column(Integer, ForeignKey("services.id"), unique=True)
    verification_revision = Column(String(32), index=True)
    request_key = Column(String(36))
    details = Column(JSON, nullable=False)
    submitted_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    reviewed_at = Column(DateTime(timezone=True))
    reviewed_by = Column(Integer, ForeignKey("users.id"))
    review_note = Column(String(300))


class PostingFile(Base):
    __tablename__ = "posting_files"

    posting_id = Column(Integer, ForeignKey("posting_submissions.id"), primary_key=True)
    kind = Column(String(16), primary_key=True)
    content_type = Column(String(40), nullable=False)
    content = deferred(Column(LargeBinary))
