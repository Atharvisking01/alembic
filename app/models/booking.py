from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from sqlalchemy.dialects.postgresql import TSRANGE
from sqlalchemy.orm import relationship
from app.database import Base


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    booked_by = Column(Integer, ForeignKey("employees.id"), nullable=False)
    slot = Column(TSRANGE, nullable=False)
    status = Column(String(20), default="upcoming", nullable=False)
    purpose = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    asset = relationship("Asset", back_populates="bookings")
    booker = relationship("Employee")

    # Note: The EXCLUDE USING gist constraint is created in the migration
    # because SQLAlchemy doesn't natively support exclusion constraints.
