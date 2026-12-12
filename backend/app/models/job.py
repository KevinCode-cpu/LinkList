from datetime import datetime, timezone

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, Time
from app.core.database import Base


class Job(Base):

    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True)

    customer_id = Column(Integer, ForeignKey("users.id"))
    provider_id = Column(Integer, ForeignKey("users.id"))
    service_id = Column(Integer, ForeignKey("services.id"))

    title = Column(String)

    description = Column(String)

    category = Column(String)

    budget = Column(Integer)

    locality = Column(String)

    district = Column(String)

    state = Column(String)

    pin_code = Column(String)
    payment_type = Column(String, default="fixed")
    booking_date = Column(Date)
    booking_time = Column(Time)
    address = Column(String)
    image_url = Column(String)
    estimated_price = Column(Integer)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    status = Column(String, default="open")
