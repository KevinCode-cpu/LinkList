from sqlalchemy import Column, Integer, String

from app.core.database import Base


class AuthAttempt(Base):
    __tablename__ = "auth_attempts"

    key = Column(String(64), primary_key=True)
    attempts = Column(Integer, nullable=False)
    expires_at = Column(Integer, nullable=False, index=True)
