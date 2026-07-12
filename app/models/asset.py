from sqlalchemy import (
    Column, Integer, String, Date, Numeric, Boolean, ForeignKey, DateTime, func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.database import Base


class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    asset_tag = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    category_id = Column(Integer, ForeignKey("asset_categories.id"), nullable=True)
    serial_number = Column(String(100), nullable=True)
    acquisition_date = Column(Date, nullable=True)
    acquisition_cost = Column(Numeric(12, 2), nullable=True)
    condition = Column(String(30), nullable=True)
    location = Column(String(150), nullable=True)
    photo_url = Column(String, nullable=True)
    documents = Column(JSONB, default=list)
    is_bookable = Column(Boolean, default=False)
    status = Column(String(20), nullable=False, default="available")
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    category = relationship("AssetCategory", lazy="joined")
    allocations = relationship("Allocation", back_populates="asset")
    maintenance_requests = relationship("MaintenanceRequest", back_populates="asset")
    bookings = relationship("Booking", back_populates="asset")
