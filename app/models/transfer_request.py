from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from app.database import Base


class TransferRequest(Base):
    __tablename__ = "transfer_requests"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    requested_by = Column(Integer, ForeignKey("employees.id"), nullable=False)
    current_holder_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    status = Column(String(20), default="requested", nullable=False)
    approved_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    resolved_at = Column(DateTime, nullable=True)
