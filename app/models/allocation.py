from sqlalchemy import (
    Column, Integer, String, Date, Boolean, ForeignKey, DateTime, func, Index,
)
from sqlalchemy.orm import relationship
from app.database import Base


class Allocation(Base):
    __tablename__ = "allocations"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    allocated_at = Column(DateTime, server_default=func.now())
    expected_return_date = Column(Date, nullable=True)
    returned_at = Column(DateTime, nullable=True)
    return_condition_notes = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)

    # Relationships
    asset = relationship("Asset", back_populates="allocations")
    employee = relationship("Employee", back_populates="allocations")
    department = relationship("Department")

    __table_args__ = (
        # Partial unique index: only one active allocation per asset
        Index(
            "one_active_allocation_per_asset",
            "asset_id",
            unique=True,
            postgresql_where=(is_active == True),  # noqa: E712
        ),
    )
