from sqlalchemy import Column, DateTime, ForeignKey, Integer, String

from app.core.database import Base


class LoginSession(Base):
    __tablename__ = "login_sessions"

    token_digest = Column(String(64), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
