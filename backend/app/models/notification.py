from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, DateTime, func
from app.core.database import Base


class Notification(Base):

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"))

    title = Column(String)

    message = Column(String)

    kind = Column(String(40))

    target_id = Column(Integer)

    is_read = Column(Boolean, default=False)

    created_at = Column(DateTime, server_default=func.now())
