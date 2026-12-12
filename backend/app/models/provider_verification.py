from sqlalchemy import Column, DateTime, ForeignKey, Integer, LargeBinary, String
from sqlalchemy.orm import deferred

from app.core.database import Base


class ProviderVerification(Base):
    __tablename__ = "provider_verifications"

    provider_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    document_type = Column(String(40), nullable=False)
    revision = Column(String(32), nullable=False)
    pdf = deferred(Column(LargeBinary, nullable=True))
    content_type = Column(String(40))
    status = Column(String(20), nullable=False, index=True)
    submitted_at = Column(DateTime(timezone=True), nullable=False)
    decided_at = Column(DateTime(timezone=True))
    decided_by = Column(Integer, ForeignKey("users.id"))
    reason = Column(String(300))
