from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.database import Base


class MaintenanceRequest(Base):
    __tablename__ = "maintenance_requests"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    raised_by = Column(Integer, ForeignKey("employees.id"), nullable=False)
    issue_description = Column(String, nullable=True)
    priority = Column(String(20), nullable=True)
    photo_url = Column(String, nullable=True)
    status = Column(String(30), default="pending", nullable=False)
    approved_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    technician_name = Column(String(100), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    resolved_at = Column(DateTime, nullable=True)

    # Relationships
    asset = relationship("Asset", back_populates="maintenance_requests")
    raiser = relationship("Employee", foreign_keys=[raised_by])
    approver = relationship("Employee", foreign_keys=[approved_by])
