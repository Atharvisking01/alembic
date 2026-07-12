from sqlalchemy import Column, Integer, String, Date, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.database import Base


class AuditCycle(Base):
    __tablename__ = "audit_cycles"

    id = Column(Integer, primary_key=True, index=True)
    scope_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    scope_location = Column(String(150), nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    status = Column(String(20), default="open", nullable=False)
    created_by = Column(Integer, ForeignKey("employees.id"), nullable=False)
    closed_at = Column(DateTime, nullable=True)

    # Relationships
    creator = relationship("Employee")
    department = relationship("Department")
    auditors = relationship("AuditCycleAuditor", back_populates="audit_cycle")
    items = relationship("AuditItem", back_populates="audit_cycle")


class AuditCycleAuditor(Base):
    __tablename__ = "audit_cycle_auditors"

    audit_cycle_id = Column(
        Integer, ForeignKey("audit_cycles.id"), primary_key=True
    )
    auditor_id = Column(
        Integer, ForeignKey("employees.id"), primary_key=True
    )

    # Relationships
    audit_cycle = relationship("AuditCycle", back_populates="auditors")
    auditor = relationship("Employee")


class AuditItem(Base):
    __tablename__ = "audit_items"

    id = Column(Integer, primary_key=True, index=True)
    audit_cycle_id = Column(Integer, ForeignKey("audit_cycles.id"), nullable=False)
    asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    result = Column(String(20), default="pending", nullable=False)
    note = Column(String, nullable=True)
    checked_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    checked_at = Column(DateTime, nullable=True)

    # Relationships
    audit_cycle = relationship("AuditCycle", back_populates="items")
    asset = relationship("Asset")
    checker = relationship("Employee")
