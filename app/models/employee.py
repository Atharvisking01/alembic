from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.database import Base


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    role = Column(String(20), nullable=False, default="employee")
    status = Column(String(20), default="active", nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    department = relationship(
        "Department",
        foreign_keys=[department_id],
        back_populates="employees",
    )
    allocations = relationship("Allocation", back_populates="employee")
    notifications = relationship("Notification", back_populates="employee")
