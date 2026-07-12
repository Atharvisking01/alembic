from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.database import Base


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    parent_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    head_employee_id = Column(
        Integer,
        ForeignKey("employees.id", use_alter=True, name="fk_head"),
        nullable=True,
    )
    status = Column(String(20), default="active", nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    parent = relationship("Department", remote_side="Department.id", backref="children")
    head = relationship("Employee", foreign_keys=[head_employee_id], lazy="joined")
    employees = relationship(
        "Employee",
        foreign_keys="Employee.department_id",
        back_populates="department",
    )
